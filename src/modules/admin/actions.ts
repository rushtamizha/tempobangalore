"use server";

import { after } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { requireAdmin } from "@/modules/auth/guard";
import { processOutbox, requeueEmail } from "@/modules/email/outbox";
import { audit } from "./audit";
import { getResource, resourceSchema } from "./resources";
import { revalidateContent } from "./revalidate";

export type AdminResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const uuid = z.string().uuid();

function pgError(message: string) {
  if (message.includes("duplicate key")) return "A record with this value already exists (check slug / code).";
  if (message.includes("violates foreign key")) return "This record is referenced elsewhere and can't be removed.";
  if (message.includes("violates check constraint")) return "Some values are out of the allowed range.";
  return "Save failed. Please check the values and try again.";
}

export async function saveRecord(resourceKey: string, id: string | null, values: unknown): Promise<AdminResult> {
  const def = getResource(resourceKey);
  if (!def || def.readOnly) return { ok: false, error: "Not allowed" };
  const admin = await requireAdmin(def.minRole);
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
  if (id && !before) return { ok: false, error: "Record not found" };
  if (def.table === "pages" && before?.published_at && data.status === "published") data.published_at = before.published_at;

  const res = id
    ? await db.from(def.table).update(data).eq("id", id).select("id").single()
    : await db.from(def.table).insert(data).select("id").single();
  if (res.error) return { ok: false, error: pgError(res.error.message) };

  await audit(admin, id ? "update" : "create", def.table, res.data.id, { before, after: data });
  const paths = def.table === "pages" ? [before?.slug ? `/${before.slug}` : "", `/${data.slug}`, `/blog/${data.slug}`, "/sitemap.xml"].filter(Boolean) : [];
  revalidateContent(def.tags, paths);
  return { ok: true, id: res.data.id };
}

export async function deleteRecord(resourceKey: string, id: string): Promise<AdminResult> {
  const def = getResource(resourceKey);
  if (!def?.canDelete) return { ok: false, error: "Not allowed" };
  const admin = await requireAdmin(def.minRole === "owner" ? "owner" : "admin");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  const db = serviceClient();
  const { data: before } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
  const { error } = await db.from(def.table).delete().eq("id", id);
  if (error) return { ok: false, error: pgError(error.message) };
  await audit(admin, "delete", def.table, id, { before });
  revalidateContent(def.tags);
  return { ok: true };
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
  const admin = await requireAdmin("admin");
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
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------
const transitionSchema = z.object({
  bookingId: z.string().uuid(),
  to: z.enum(["confirmed", "assigned", "completed", "cancelled", "declined"]),
  note: z.string().trim().max(1000).optional(),
  vehicleId: z.string().uuid().optional(),
  notify: z.boolean().default(true),
}).strict();

export async function transitionBookingAction(raw: unknown): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = transitionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const { bookingId, to, note, vehicleId, notify } = parsed.data;
  const db = serviceClient();
  const { error } = await db.rpc("transition_booking", { p_booking: bookingId, p_to: to, p_actor: admin.id, p_note: note ?? null, p_vehicle: vehicleId ?? null });
  if (error) {
    if (error.message.includes("bookings_no_vehicle_overlap") || error.code === "23P01") return { ok: false, error: "That vehicle is already assigned to an overlapping trip." };
    if (error.message.includes("INVALID_TRANSITION")) return { ok: false, error: "This status change isn't allowed from the current status." };
    if (error.message.includes("VEHICLE_REQUIRED")) return { ok: false, error: "Select a vehicle to assign." };
    return { ok: false, error: "Could not update the booking" };
  }
  await audit(admin, `booking_${to}`, "bookings", bookingId, { note, vehicleId });
  if (notify) {
    const { queueStatusEmail } = await import("@/modules/bookings/admin-service");
    await queueStatusEmail(bookingId, to, note ?? null);
    after(() => processOutbox(5).catch((e) => console.error(e)));
  }
  return { ok: true };
}

export async function saveInternalNotes(bookingId: string, notes: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!uuid.safeParse(bookingId).success) return { ok: false, error: "Invalid booking" };
  const clean = z.string().max(5000).safeParse(notes);
  if (!clean.success) return { ok: false, error: "Notes too long" };
  const { error } = await serviceClient().from("bookings").update({ internal_notes: clean.data }).eq("id", bookingId);
  if (error) return { ok: false, error: "Could not save notes" };
  await audit(admin, "update_notes", "bookings", bookingId, null);
  return { ok: true };
}

export async function resendEmailAction(emailId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!uuid.safeParse(emailId).success) return { ok: false, error: "Invalid email" };
  await requeueEmail(emailId);
  await audit(admin, "resend_email", "email_outbox", emailId, null);
  after(() => processOutbox(5).catch((e) => console.error(e)));
  return { ok: true };
}

export async function runOutboxNow(): Promise<AdminResult> {
  await requireAdmin("admin");
  await processOutbox(25);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------
export async function registerMedia(raw: unknown): Promise<AdminResult> {
  const admin = await requireAdmin();
  const { verifyUploadResult } = await import("@/modules/admin/cloudinary");
  const media = verifyUploadResult(raw);
  if (!media) return { ok: false, error: "Upload could not be verified" };
  const { data, error } = await serviceClient().from("media_assets").upsert({ ...media, uploaded_by: admin.id }, { onConflict: "public_id" }).select("id").single();
  if (error) return { ok: false, error: "Could not save media" };
  await audit(admin, "upload", "media_assets", data.id, { public_id: media.public_id });
  return { ok: true, id: data.id };
}

export async function updateMediaAlt(id: string, alt: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
  await serviceClient().from("media_assets").update({ alt: alt.slice(0, 200) }).eq("id", id);
  await audit(admin, "update", "media_assets", id, { alt });
  return { ok: true };
}
