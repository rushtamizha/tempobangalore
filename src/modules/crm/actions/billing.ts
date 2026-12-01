"use server";

import { revalidatePath } from "next/cache";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { billingSchema } from "../server/billing";
import { fail, invalid, type Result } from "../server/common";

/** Business, GST and bank details printed on documents. Stored privately (is_public = false). */
export async function saveBillingAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("system");
  const p = billingSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const db = serviceClient();
  const { data: before } = await db.from("settings").select("value").eq("key", "billing").maybeSingle();
  const { error } = await db.from("settings").upsert({ key: "billing", value: p.data, is_public: false, updated_at: new Date().toISOString() });
  if (error) return fail("Could not save the billing details.");
  // Bank details are left out of the audit diff; the log records that they changed.
  const strip = (v: unknown) => (v && typeof v === "object" ? { ...(v as Record<string, unknown>), bank: "[changed or kept]" } : v);
  await audit(admin, "update", "settings", "billing", { before: strip(before?.value), after: strip(p.data) });
  revalidatePath("/admin/billing");
  return { ok: true };
}
