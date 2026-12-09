"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { adminConfig, hashMatches, hashPassword } from "@/modules/auth/credentials";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "./audit";

export type StaffResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const password = z.string().min(10, "Use at least 10 characters").max(200);
const staffSchema = z.object({
  full_name: z.string().trim().min(2, "Add the person's name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  phone: z.string().trim().max(20),
  role: z.enum(["owner", "accounts", "sales"]),
  is_active: z.boolean(),
  password: z.union([z.literal(""), password]),
});
export type StaffInput = z.input<typeof staffSchema>;

const fieldErrors = (e: z.ZodError) => {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[String(i.path[0])] ??= i.message;
  return out;
};

/** Owner only: add or change a staff login. A new login needs a password; for an existing one it's optional (reset). */
export async function saveStaff(id: string | null, raw: unknown): Promise<StaffResult> {
  const admin = await requireAdmin("system");
  const parsed = staffSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  if (!id && !v.password) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { password: "Set a password for the new login" } };
  if (v.email === adminConfig().email) {
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { email: "This is the main owner login from the server settings. Use another email." } };
  }
  if (id && id === admin.id && (!v.is_active || v.role !== "owner")) {
    return { ok: false, error: "You can't switch off your own login or remove your own owner role." };
  }

  const db = serviceClient();
  const row = { full_name: v.full_name, email: v.email, phone: v.phone || null, role: v.role, is_active: v.is_active, ...(v.password ? { password_hash: hashPassword(v.password) } : {}) };
  const before = id ? (await db.from("staff_users").select("id, email, full_name, role, is_active").eq("id", id).maybeSingle()).data : null;
  if (id && !before) return { ok: false, error: "Staff member not found" };
  const res = id ? await db.from("staff_users").update(row).eq("id", id).select("id").single() : await db.from("staff_users").insert(row).select("id").single();
  if (res.error) {
    return res.error.message.includes("duplicate key")
      ? { ok: false, error: "Please fix the highlighted fields", fieldErrors: { email: "Another staff login already uses this email" } }
      : { ok: false, error: "Save failed. Please try again." };
  }
  await audit(admin, id ? "update" : "create", "staff_users", res.data.id, { before, after: { ...row, password_hash: v.password ? "[changed]" : undefined } });
  return { ok: true, id: res.data.id };
}

/** Owner only: delete a staff login. Enquiries and tasks assigned to them stay, unassigned. Your own login stays. */
export async function deleteStaff(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin("system");
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid staff member." };
  if (id === admin.id) return { ok: false, error: "You can't delete your own login." };
  const db = serviceClient();
  const { data: before } = await db.from("staff_users").select("id, email, full_name, role, is_active").eq("id", id).maybeSingle();
  if (!before) return { ok: false, error: "This login is already deleted." };
  const { error } = await db.from("staff_users").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete the login. Try again." };
  await audit(admin, "delete", "staff_users", id, { before });
  revalidatePath("/admin/staff");
  return { ok: true };
}

/** Any staff login can change its own password. The owner login from the server settings is changed there. */
export async function changeOwnPassword(raw: unknown): Promise<StaffResult> {
  const admin = await requireAdmin();
  if (!admin.id) return { ok: false, error: "The main owner password is set in the server settings (ADMIN_PASSWORD_HASH)." };
  const parsed = z.object({ current: z.string().min(1, "Enter your current password"), next: password }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error) };
  const db = serviceClient();
  const { data } = await db.from("staff_users").select("password_hash").eq("id", admin.id).single();
  if (!data || !hashMatches(parsed.data.current, data.password_hash)) {
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { current: "That isn't your current password" } };
  }
  const { error } = await db.from("staff_users").update({ password_hash: hashPassword(parsed.data.next) }).eq("id", admin.id);
  if (error) return { ok: false, error: "Couldn't change the password. Please try again." };
  await audit(admin, "change_password", "staff_users", admin.id, null);
  return { ok: true, id: admin.id };
}
