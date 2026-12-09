"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { documentSeries } from "../documents/model";
import { getBillingSettings } from "../server/billing";
import { dbError, fail, invalid, newShareToken, nextNumber, num, refreshBooking, releaseNumber, type Result } from "../server/common";

const id = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const mode = z.enum(["cash", "upi", "bank_transfer", "card", "cheque", "other"]);
const amount = z.coerce.number().positive("More than 0").max(10_000_000, "Too large");

const paymentSchema = z.object({
  bookingId: id,
  kind: z.enum(["advance", "balance", "other", "refund"]),
  amount,
  paidOn: date,
  mode,
  reference: z.string().trim().max(120).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict();

/** Money received from (or refunded to) a customer. Each one gets a receipt number from its own series. */
export async function recordPaymentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("billing");
  const p = paymentSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: b } = await db.from("bookings").select("id, is_test").eq("id", v.bookingId).maybeSingle();
  if (!b) return fail("Booking not found.");
  if (v.kind === "refund") {
    const { data: fin } = await db.from("booking_finance").select("received, refunded").eq("booking_id", v.bookingId).maybeSingle();
    if (v.amount > num(fin?.received) - num(fin?.refunded) + 0.001) return fail("The refund is more than the customer has paid.", { amount: "Too much" });
  }
  const settings = await getBillingSettings();
  let receipt: string;
  try {
    receipt = await nextNumber(documentSeries(settings.prefixes.receipt, v.paidOn, b.is_test));
  } catch {
    return fail("Could not number the receipt. Try again.");
  }
  const row = {
    booking_id: v.bookingId, kind: v.kind, amount: v.amount, paid_on: v.paidOn, mode: v.mode, reference: v.reference || null,
    notes: v.notes || null, receipt_number: receipt, share_token: newShareToken("r"), created_by: admin.email,
  };
  const { data, error } = await db.from("payments").insert(row).select("id").single();
  if (error || !data) return fail("Could not save the payment.");
  await audit(admin, v.kind === "refund" ? "refund" : "payment", "payments", data.id, { ...row, share_token: undefined });
  refreshBooking(v.bookingId);
  revalidatePath("/admin/payments");
  return { ok: true, id: data.id };
}

/** Money taken off a settled booking opens it again, so "Settled" never sits beside money still owed. */
async function reopenIfOwed(bookingId: string | null) {
  if (!bookingId) return;
  const db = serviceClient();
  const { data: fin } = await db.from("booking_finance").select("balance_due, vendor_balance").eq("booking_id", bookingId).maybeSingle();
  if (num(fin?.balance_due) > 0.5 || num(fin?.vendor_balance) > 0.5) {
    await db.from("bookings").update({ settled_at: null }).eq("id", bookingId).not("settled_at", "is", null);
  }
}

/** Until migration 000011 is applied, the database refuses payment deletes on real bookings; say so plainly. */
const deleteError = (message: string) => message.includes("cannot be deleted")
  ? "The database still blocks deleting payments on real bookings. It needs the database update that comes with this change."
  : dbError(message, "Could not delete the payment.");

/**
 * Delete a customer payment entered by mistake. It comes off the money received (or refunded) and its receipt link
 * stops working. An invoice that already lists it stays as issued. Every delete is kept in the audit log.
 */
export async function deletePaymentAction(paymentId: string): Promise<Result> {
  const admin = await requireAdmin("billing");
  if (!id.safeParse(paymentId).success) return fail("Invalid payment.");
  const db = serviceClient();
  const { data: p } = await db.from("payments").select("booking_id, kind, amount, paid_on, receipt_number, document_id").eq("id", paymentId).maybeSingle();
  if (!p) return fail("This payment is already deleted.");
  const { error } = await db.from("payments").delete().eq("id", paymentId);
  if (error) return fail(deleteError(error.message));
  await releaseNumber(p.receipt_number);
  await reopenIfOwed(p.booking_id);
  await audit(admin, "delete", "payments", paymentId, { kind: p.kind, amount: p.amount, paidOn: p.paid_on, receipt: p.receipt_number, bookingId: p.booking_id, invoiceId: p.document_id });
  refreshBooking(p.booking_id);
  revalidatePath("/admin/payments");
  return { ok: true };
}

const vendorPaymentSchema = z.object({
  vendorId: id,
  bookingId: id.nullable(),
  amount,
  paidOn: date,
  mode,
  reference: z.string().trim().max(120).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict();

export async function recordVendorPaymentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("vendors");
  const p = vendorPaymentSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  if (v.bookingId) {
    const { data: b } = await db.from("bookings").select("vendor_id").eq("id", v.bookingId).maybeSingle();
    if (!b) return fail("Booking not found.");
    if (b.vendor_id && b.vendor_id !== v.vendorId) return fail("This booking is assigned to a different vendor.");
  }
  const row = { vendor_id: v.vendorId, booking_id: v.bookingId, amount: v.amount, paid_on: v.paidOn, mode: v.mode, reference: v.reference || null, notes: v.notes || null, created_by: admin.email };
  const { data, error } = await db.from("vendor_payments").insert(row).select("id").single();
  if (error || !data) return fail("Could not save the vendor payment.");
  await audit(admin, "vendor_payment", "vendor_payments", data.id, row);
  refreshBooking(v.bookingId);
  revalidatePath("/admin/vendor-payments");
  return { ok: true, id: data.id };
}

/** Delete a payment to a vendor entered by mistake. It comes off what the vendor has been paid; the audit log keeps it. */
export async function deleteVendorPaymentAction(paymentId: string): Promise<Result> {
  const admin = await requireAdmin("vendors");
  if (!id.safeParse(paymentId).success) return fail("Invalid payment.");
  const db = serviceClient();
  const { data: p } = await db.from("vendor_payments").select("booking_id, vendor_id, amount, paid_on").eq("id", paymentId).maybeSingle();
  if (!p) return fail("This payment is already deleted.");
  const { error } = await db.from("vendor_payments").delete().eq("id", paymentId);
  if (error) return fail(deleteError(error.message));
  await reopenIfOwed(p.booking_id);
  await audit(admin, "delete", "vendor_payments", paymentId, { vendorId: p.vendor_id, amount: p.amount, paidOn: p.paid_on, bookingId: p.booking_id });
  refreshBooking(p.booking_id);
  revalidatePath("/admin/vendor-payments");
  return { ok: true };
}

/** Close the books on a finished trip once the customer has paid in full and the vendor has been paid. */
export async function markSettledAction(bookingId: string): Promise<Result> {
  const admin = await requireAdmin("finance");
  if (!id.safeParse(bookingId).success) return fail("Invalid booking.");
  const db = serviceClient();
  const [{ data: b }, { data: fin }] = await Promise.all([
    db.from("bookings").select("status, settled_at").eq("id", bookingId).maybeSingle(),
    db.from("booking_finance").select("balance_due, vendor_balance").eq("booking_id", bookingId).maybeSingle(),
  ]);
  if (!b) return fail("Booking not found.");
  if (b.status !== "completed" && b.status !== "cancelled") return fail("Settle the booking after the trip is completed or cancelled.");
  if (num(fin?.balance_due) > 0.5) return fail("The customer still owes money on this booking.");
  if (num(fin?.vendor_balance) > 0.5) return fail("The vendor hasn't been paid in full yet.");
  const { error } = await db.from("bookings").update({ settled_at: new Date().toISOString() }).eq("id", bookingId);
  if (error) return fail("Could not settle the booking.");
  await audit(admin, "settle", "bookings", bookingId, null);
  refreshBooking(bookingId);
  return { ok: true };
}
