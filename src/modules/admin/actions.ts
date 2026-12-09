"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { requireAdmin } from "@/modules/auth/guard";
import { processOutbox, requeueEmail } from "@/modules/email/outbox";
import { deleteCustomerAction } from "@/modules/crm/actions/customers";
import { deleteVendorAction } from "@/modules/crm/actions/vendors";
import { can } from "@/modules/auth/permissions";
import { audit } from "./audit";
import { driverHasPayments, OWNER_ONLY } from "./in-use";
import { deleteUnusedImages, droppedImages, imagesIn } from "./media-cleanup";
import { purgeCategory, purgeDriver, purgeVehicleType, type PurgedContent } from "./purge";
import { getResource, inScope, resourcePerm, resourceSchema } from "./resources";
import { revalidateContent } from "./revalidate";

export type AdminResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const uuid = z.string().uuid();

function pgError(message: string) {
  if (message.includes("duplicate key")) return "A record with this value already exists (check slug / code).";
  if (message.includes("violates foreign key")) return "Other records still use this one, so it can't be deleted.";
  if (message.includes("violates check constraint")) return "Some values are out of the allowed range.";
  return "Save failed. Please check the values and try again.";
}

export async function saveRecord(resourceKey: string, id: string | null, values: unknown): Promise<AdminResult> {
  const def = getResource(resourceKey);
  if (!def || def.readOnly) return { ok: false, error: "Not allowed" };
  const admin = await requireAdmin(resourcePerm(def));
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  if (!id && def.canCreate === false) return { ok: false, error: "Records of this type can't be created here" };

  const parsed = resourceSchema(def).safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors };
  }
  const data = { ...parsed.data } as Record<string, unknown>;
  for (const f of def.fields) if (f.type === "richtext" && typeof data[f.name] === "string") data[f.name] = sanitizeRichText(data[f.name] as string);
  if (def.table === "pages" && data.status === "published") data.published_at ??= new Date().toISOString();
  if (def.table === "discount_rules" && typeof data.code === "string") data.code = data.code.toUpperCase();

  const db = serviceClient();
  const before = id ? (await db.from(def.table).select("*").eq("id", id).maybeSingle()).data : null;
  if (id && !inScope(def, before)) return { ok: false, error: "Record not found" };
  if (def.table === "vehicles" && typeof data.registration_no === "string") data.registration_no = data.registration_no.trim().toUpperCase().replace(/\s+/g, " ");

  const res = id
    ? await db.from(def.table).update(data).eq("id", id).select("id").single()
    : await db.from(def.table).insert(data).select("id").single();
  if (res.error) return { ok: false, error: pgError(res.error.message) };

  await audit(admin, id ? "update" : "create", def.table, res.data.id, { before, after: data });
  revalidateContent(def.tags);
  // A removed or replaced image goes from Cloudinary and the media list, unless other content still shows it.
  const dropped = before ? droppedImages(before, { ...before, ...data }) : [];
  if (dropped.length) after(() => deleteUnusedImages(dropped));
  return { ok: true, id: res.data.id };
}

/**
 * Records that take website content with them when deleted (purge.ts): a category its vehicles, a vehicle its
 * photos, prices, page and bookings. A driver takes the payments made to them. Everything else is one row, and the
 * database clears links to it.
 */
const PURGE: Record<string, (id: string) => Promise<PurgedContent>> = {
  vehicle_categories: purgeCategory,
  vehicle_models: purgeVehicleType,
};

/** A deleted log entry is noted in brief. Copying it whole into the audit log would keep the space it took. */
const LOG_SUMMARY: Record<string, string[]> = {
  audit_logs: ["created_at", "actor_email", "action", "entity", "entity_id"],
  email_outbox: ["created_at", "to_email", "subject", "status"],
};

export async function deleteRecord(resourceKey: string, id: string): Promise<AdminResult> {
  const def = getResource(resourceKey);
  if (!def?.canDelete) return { ok: false, error: "Not allowed" };
  const admin = await requireAdmin(def.deletePerm ?? resourcePerm(def));
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  // Vendors and customers have their own delete, shared with their pages.
  if (def.table === "vendors") return deleteVendorAction(id);
  if (def.table === "guest_leads") return deleteCustomerAction(id);
  const db = serviceClient();
  const { data: before } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
  if (!inScope(def, before)) return { ok: false, error: "Record not found" };

  const purge = PURGE[def.table];
  let purged: PurgedContent | null = null;
  if (def.table === "drivers") {
    // Payment history goes only on the owner's say.
    if (!can(admin.role, "system") && (await driverHasPayments(id))) return { ok: false, error: OWNER_ONLY.driver };
    const failed = await purgeDriver(id);
    if (failed) return { ok: false, error: failed };
  } else if (purge) {
    const result = await purge(id);
    if (result.error) {
      // Part of it may be gone already. The images of what's gone still leave Cloudinary.
      if (result.images.size) after(() => deleteUnusedImages(result.images));
      return { ok: false, error: result.error };
    }
    purged = result;
  } else {
    const { error } = await db.from(def.table).delete().eq("id", id);
    if (error) return { ok: false, error: pgError(error.message) };
  }

  const summary = LOG_SUMMARY[def.table];
  await audit(admin, "delete", def.table, id, { before: summary && before ? Object.fromEntries(summary.map((k) => [k, before[k]])) : before });
  revalidateContent(purged ? [...def.tags, "fleet", "pricing", "home", ...(purged.pages ? ["pages"] : [])] : def.tags);
  // Its images go from Cloudinary and the media list too, unless other content still shows them.
  const images = new Set([...imagesIn(before), ...(purged?.images ?? [])]);
  if (images.size) after(() => deleteUnusedImages(images));
  return { ok: true };
}

/** Owner only: clear Email logs or Audit logs older than three months, to free space. Queued emails are kept. */
export async function clearOldLogs(resourceKey: "email-logs" | "audit-logs"): Promise<AdminResult & { removed?: number }> {
  const admin = await requireAdmin("system");
  const def = getResource(resourceKey);
  if (!def || (def.table !== "email_outbox" && def.table !== "audit_logs")) return { ok: false, error: "Not allowed" };
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 3);
  let q = serviceClient().from(def.table).delete({ count: "exact" }).lt("created_at", cutoff.toISOString());
  if (def.table === "email_outbox") q = q.in("status", ["sent", "failed", "dead"]);
  const { error, count } = await q;
  if (error) return { ok: false, error: "Could not clear the old entries. Try again." };
  await audit(admin, "clear_old", def.table, null, { olderThan: cutoff.toISOString().slice(0, 10), removed: count ?? 0 });
  revalidatePath(`/admin/${resourceKey}`);
  return { ok: true, removed: count ?? 0 };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
const siteSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  legalName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(200),
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().max(30),
  email: z.string().trim().email(),
  address: z.object({ street: z.string().trim().max(200), locality: z.string().trim().max(80), region: z.string().trim().max(80), postalCode: z.string().trim().max(12), country: z.string().trim().length(2) }).strict(),
  hours: z.string().trim().max(120),
  socials: z.object({ instagram: z.string().url().or(z.literal("")), facebook: z.string().url().or(z.literal("")), youtube: z.string().url().or(z.literal("")), x: z.string().url().or(z.literal("")) }).partial().strict(),
  googleReviewsUrl: z.string().url().or(z.literal("")),
  googleRating: z.object({ value: z.coerce.number().min(1).max(5), count: z.coerce.number().int().min(1), verifiedAt: z.string().min(4) }).strict().nullable(),
  logoUrl: z.string().max(1000),
  heroImageUrl: z.string().max(1000),
  cancellationTerms: z.string().trim().max(2000),
  defaultInclusions: z.array(z.string().trim().min(1).max(120)).max(20),
  defaultExclusions: z.array(z.string().trim().min(1).max(120)).max(20),
  domain: z.string().trim().max(120),
  geo: z.object({ lat: z.coerce.number(), lng: z.coerce.number() }).strict().nullable(),
}).strict();

const bookingSettingsSchema = z.object({
  minLeadHours: z.coerce.number().int().min(0).max(72),
  maxAdvanceDays: z.coerce.number().int().min(1).max(730),
  maxTripDays: z.coerce.number().int().min(1).max(60),
  localPackages: z.array(z.object({ label: z.string().trim().min(2).max(40), hours: z.coerce.number().int().min(1).max(24), km: z.coerce.number().int().min(1).max(1000) }).strict()).min(1).max(10),
}).strict();

export async function saveSettings(key: "site" | "booking", raw: unknown): Promise<AdminResult> {
  const admin = await requireAdmin("system");
  const parsed = (key === "site" ? siteSettingsSchema : bookingSettingsSchema).safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors };
  }
  const db = serviceClient();
  const { data: before } = await db.from("settings").select("value").eq("key", key).maybeSingle();
  const { error } = await db.from("settings").upsert({ key, value: parsed.data, is_public: true, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: "Could not save settings" };
  await audit(admin, "update", "settings", key, { before: before?.value, after: parsed.data });
  revalidateContent(["settings"], ["/"]);
  // A logo or hero image that was removed or replaced.
  const dropped = droppedImages(before?.value, parsed.data);
  if (dropped.length) after(() => deleteUnusedImages(dropped));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------
// Booking status changes moved to src/modules/crm/actions/bookings.ts (move_booking).

export async function resendEmailAction(emailId: string): Promise<AdminResult> {
  const admin = await requireAdmin("crm");
  if (!uuid.safeParse(emailId).success) return { ok: false, error: "Invalid email" };
  await requeueEmail(emailId);
  await audit(admin, "resend_email", "email_outbox", emailId, null);
  after(() => processOutbox(5).catch((e) => console.error(e)));
  return { ok: true };
}
// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------
export async function registerMedia(raw: unknown): Promise<AdminResult> {
  const admin = await requireAdmin("content");
  const { verifyUploadResult } = await import("@/modules/admin/cloudinary");
  const media = verifyUploadResult(raw);
  if (!media) return { ok: false, error: "Upload could not be verified" };
  // uploaded_by points at the old admin_profiles table, which staff logins aren't in; the audit log names the uploader.
  const { data, error } = await serviceClient().from("media_assets").upsert(media, { onConflict: "public_id" }).select("id").single();
  if (error) return { ok: false, error: "Could not save media" };
  await audit(admin, "upload", "media_assets", data.id, { public_id: media.public_id });
  return { ok: true, id: data.id };
}

