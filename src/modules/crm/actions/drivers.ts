"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { dbError, fail, invalid, refreshBooking, type Result } from "../server/common";

const id = z.string().uuid();

const driverPaymentSchema = z.object({
  driverId: z.string().uuid("Choose the driver"),
  bookingId: id.nullable(),
  amount: z.coerce.number().positive("More than 0").max(10_000_000, "Too large"),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  mode: z.enum(["cash", "upi", "bank_transfer", "card", "cheque", "other"]),
  reference: z.string().trim().max(120).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict();

/** Money paid to one of our own drivers, for one trip or for a period. A payment for a trip counts in that trip's profit. */
export async function recordDriverPaymentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("vendors");
  const p = driverPaymentSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: driver } = await db.from("drivers").select("id, vendor_id").eq("id", v.driverId).maybeSingle();
  if (!driver) return fail("Driver not found.", { driverId: "Choose the driver" });
  if (driver.vendor_id) return fail("This driver works for a vendor. Pay the vendor instead.", { driverId: "A vendor's driver" });
  if (v.bookingId) {
    const { data: b } = await db.from("bookings").select("id").eq("id", v.bookingId).maybeSingle();
    if (!b) return fail("Booking not found.", { bookingId: "Booking not found" });
  }
  const row = {
    driver_id: v.driverId, booking_id: v.bookingId, amount: v.amount, paid_on: v.paidOn, mode: v.mode,
    reference: v.reference || null, notes: v.notes || null, created_by: admin.email,
  };
  const { data, error } = await db.from("driver_payments").insert(row).select("id").single();
  if (error || !data) return fail("Could not save the driver payment.");
  await audit(admin, "driver_payment", "driver_payments", data.id, row);
  refreshBooking(v.bookingId);
  revalidatePath("/admin/driver-payments");
  return { ok: true, id: data.id };
}

/** Delete a payment to a driver entered by mistake. It comes off what they have been paid; the audit log keeps it. */
export async function deleteDriverPaymentAction(paymentId: string): Promise<Result> {
  const admin = await requireAdmin("vendors");
  if (!id.safeParse(paymentId).success) return fail("Invalid payment.");
  const db = serviceClient();
  const { data: p } = await db.from("driver_payments").select("booking_id, driver_id, amount, paid_on").eq("id", paymentId).maybeSingle();
  if (!p) return fail("This payment is already deleted.");
  const { error } = await db.from("driver_payments").delete().eq("id", paymentId);
  if (error) return fail(dbError(error.message, "Could not delete the payment."));
  await audit(admin, "delete", "driver_payments", paymentId, { driverId: p.driver_id, amount: p.amount, paidOn: p.paid_on, bookingId: p.booking_id });
  refreshBooking(p.booking_id);
  revalidatePath("/admin/driver-payments");
  return { ok: true };
}
