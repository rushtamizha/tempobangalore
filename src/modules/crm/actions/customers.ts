"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { purgeCustomer } from "@/modules/admin/purge";
import { dbError, fail, invalid, type Result } from "../server/common";

const text = (max: number) => z.string().trim().max(max, "Too long").default("");

const customerSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2, "Add the name").max(80, "Too long"),
  email: text(120).refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Check the email address"),
  company: text(120),
  gstin: z.string().trim().toUpperCase().default("").refine((v) => v === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "Check the GSTIN (15 characters)"),
  state: text(60),
  billingAddress: text(400),
}).strict();

/**
 * Save a customer's name, email and billing details. The mobile number is how a customer is found, so it stays.
 * A GSTIN also sets the state code (its first two digits) used for GST on their invoices.
 */
export async function saveCustomerAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = customerSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const row = {
    full_name: v.fullName, email: v.email || null, company: v.company || null, gstin: v.gstin || null,
    state: v.state || null, billing_address: v.billingAddress || null, ...(v.gstin ? { state_code: v.gstin.slice(0, 2) } : {}),
  };
  const { error } = await serviceClient().from("guest_leads").update(row).eq("id", v.id);
  if (error) return fail(dbError(error.message, "Could not save the customer."));
  await audit(admin, "update", "guest_leads", v.id, row);
  revalidatePath(`/admin/customers/${v.id}`);
  revalidatePath("/admin/customers");
  return { ok: true };
}

/**
 * Delete a customer (owner only) with everything of theirs: bookings with their invoices and payments, enquiries,
 * quotations and follow-up tasks. Emails already sent stay in Email Logs.
 */
export async function deleteCustomerAction(leadId: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!z.string().uuid().safeParse(leadId).success) return fail("Invalid customer.");
  const { data: c } = await serviceClient().from("guest_leads").select("id, full_name").eq("id", leadId).maybeSingle();
  if (!c) return fail("This customer is already deleted.");
  // Their bookings (with invoices and payments), quotations, enquiries and follow-up tasks go with them.
  const failed = await purgeCustomer(leadId);
  if (failed) return fail(failed);
  await audit(admin, "delete", "guest_leads", leadId, { name: c.full_name });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
