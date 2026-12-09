"use server";

import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { audit } from "@/modules/admin/audit";
import { getSettings } from "@/modules/content/queries";
import { describeJourney } from "@/modules/bookings/describe";
import type { Journey } from "@/modules/bookings/schemas";
import { normalisePhone } from "../server/bookings";
import { dbError, fail, invalid, refreshBooking, type Result } from "../server/common";
import { invoiceOptionsFor } from "../server/invoicing";
import { rupees } from "../shared";
import { moveBookingAction } from "./bookings";
import { createDocumentAction, deleteDraftAction, issueDocumentAction, shareLinkAction } from "./documents";

/*
 * The booking screen's step-by-step flow, one action per blue button. Each one does the whole step (save, move the
 * booking on, make the customer link) so staff never hunt through tabs, and returns what to send the customer.
 */

const id = z.string().uuid();
const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time");
const money = z.coerce.number().min(0, "Can't be negative").max(10_000_000, "Too large");
const odometer = z.coerce.number().int("Whole km").min(0, "Can't be negative").max(9_999_999, "Too large").nullable();
const ist = (local: string) => new Date(`${local}:00+05:30`).toISOString();

export type Shared = { number: string; total: number | null; url: string; message: string; phone: string };

/**
 * Send invoice: create the advance or final invoice, issue it and make its link in one go. The advance invoice also
 * confirms a booking that is still a request and adds the booking voucher link; the final one adds the balance due.
 */
export async function flowInvoiceAction(raw: unknown): Promise<Result<Shared>> {
  await requireAdmin("billing");
  const p = z.object({ bookingId: id, purpose: z.enum(["advance", "final"]) }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const { bookingId, purpose } = p.data;
  const options = (await invoiceOptionsFor([bookingId])).get(bookingId);
  if (!options) return fail("Booking not found.");
  let created: Result;
  if (purpose === "advance") {
    const advances = options.payments.filter((x) => x.kind === "advance");
    const ids = (advances.length ? advances : options.payments).map((x) => x.id);
    if (!ids.length) return fail("Record the advance payment first.");
    created = await createDocumentAction({ bookingId, kind: "invoice", purpose: "advance", paymentIds: ids });
  } else {
    created = await createDocumentAction({ bookingId, kind: "invoice", purpose: "final" });
  }
  if (!created.ok) return created;
  if (!created.id) return fail("Could not start the invoice.");
  const issued = await issueDocumentAction(created.id);
  if (!issued.ok) {
    // Nothing is left half done: the draft goes, so the step can simply be tried again.
    await deleteDraftAction(created.id);
    return issued;
  }
  if (purpose === "advance" && options.status === "pending_confirmation") {
    const moved = await moveBookingAction({ bookingId, to: "confirmed", notify: false, note: "Advance received and invoiced" });
    if (!moved.ok) return fail(`The invoice is issued, but the booking couldn't be confirmed: ${moved.error}`);
  }
  const share = await shareLinkAction({ type: "document", id: created.id });
  if (!share.ok || !share.data) return fail(`The invoice is issued, but its link couldn't be made.${share.ok ? "" : ` ${share.error}`}`);
  const db = serviceClient();
  const [{ data: d }, { data: fin }] = await Promise.all([
    db.from("documents").select("number, total").eq("id", created.id).single(),
    db.from("booking_finance").select("balance_due").eq("booking_id", bookingId).maybeSingle(),
  ]);
  let message = share.data.message;
  if (purpose === "advance") {
    const voucher = await shareLinkAction({ type: "voucher", id: bookingId });
    if (voucher.ok && voucher.data) message += `\nYour booking is confirmed. Booking voucher: ${voucher.data.url}`;
  } else if (Number(fin?.balance_due ?? 0) > 0.5) {
    message += `\nBalance to pay: ${rupees(Number(fin?.balance_due))}`;
  }
  refreshBooking(bookingId);
  return { ok: true, data: { number: d?.number ?? "", total: Number(d?.total ?? 0), url: share.data.url, message, phone: share.data.phone } };
}

const assignSchema = z.object({
  bookingId: id,
  supplier: z.enum(["own", "vendor"]),
  vendorId: id.nullable(),
  vendorCost: money.nullable(),
  vehicleId: id.nullable(),
  vehicleReg: z.string().trim().toUpperCase().max(20).default(""),
  driverId: id.nullable(),
  driverName: z.string().trim().max(80).default(""),
  driverPhone: z.string().trim().max(20).default(""),
}).strict();

/**
 * Assign vehicle and driver: our own vehicle and driver, or a vendor with their vehicle and driver. A driver typed in
 * for our own vehicle is found by mobile number or added to Drivers, so their pay can be recorded later. Moves the
 * booking to Vehicle assigned and returns the message with the vehicle and driver for the customer.
 */
export async function assignTripAction(raw: unknown): Promise<Result<Shared>> {
  const admin = await requireAdmin("crm");
  const p = assignSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const vendor = v.supplier === "vendor";
  if (vendor && !can(admin.role, "vendors")) return fail("Only the owner or accounts can choose a vendor.");
  if (vendor && !v.vendorId) return fail("Choose the vendor.", { vendorId: "Choose the vendor" });
  if (!v.vehicleId && v.vehicleReg.length < 4) return fail("Add the vehicle.", { vehicleReg: "Add the number plate" });
  if (!v.driverId && v.driverName.length < 2) return fail("Add the driver.", { driverName: "Add the driver's name" });
  if (!v.driverId && v.driverPhone.replace(/\D/g, "").length < 10) return fail("Add the driver's mobile number.", { driverPhone: "10-digit mobile" });
  const db = serviceClient();
  const { data: b } = await db.from("bookings").select("status").eq("id", v.bookingId).maybeSingle();
  if (!b) return fail("Booking not found.");
  if (!["confirmed", "assigned"].includes(b.status)) return fail("Confirm the booking before assigning a vehicle.");

  let driverId = v.driverId;
  let driverName = v.driverName;
  let driverPhone = v.driverPhone ? normalisePhone(v.driverPhone) : "";
  if (driverId) {
    const { data: d } = await db.from("drivers").select("full_name, phone, vendor_id").eq("id", driverId).maybeSingle();
    if (!d) return fail("That driver no longer exists.", { driverId: "Choose again" });
    if (!vendor && d.vendor_id) return fail("That driver works for a vendor.", { driverId: "Choose one of our drivers" });
    driverName = d.full_name;
    driverPhone = d.phone;
  } else if (!vendor) {
    // Our own driver, typed in: the same mobile number means the same driver; anyone new is kept for next time.
    const { data: known } = await db.from("drivers").select("id").eq("phone", driverPhone).is("vendor_id", null).limit(1).maybeSingle();
    if (known) driverId = known.id;
    else {
      const { data: d, error } = await db.from("drivers").insert({ full_name: driverName, phone: driverPhone, is_active: true }).select("id").single();
      if (error || !d) return fail("Could not add the driver. Add them under Drivers, then choose them here.");
      driverId = d.id;
    }
  }
  if (v.vehicleId) {
    const { data: veh } = await db.from("vehicles").select("vendor_id").eq("id", v.vehicleId).maybeSingle();
    if (!veh) return fail("That vehicle no longer exists.", { vehicleId: "Choose again" });
    if (vendor ? veh.vendor_id !== v.vendorId : Boolean(veh.vendor_id)) return fail("That vehicle belongs to someone else.", { vehicleId: "Choose again" });
  }
  const update: Record<string, unknown> = {
    vehicle_id: v.vehicleId, vehicle_reg: v.vehicleId ? null : v.vehicleReg,
    driver_id: driverId, driver_name: driverName || null, driver_phone: driverPhone || null,
  };
  if (can(admin.role, "vendors")) Object.assign(update, { vendor_id: vendor ? v.vendorId : null, vendor_cost: vendor ? v.vendorCost : null });
  const { error } = await db.from("bookings").update(update).eq("id", v.bookingId);
  if (error) return fail(dbError(error.message, "Could not save the vehicle and driver."));
  await audit(admin, "assign", "bookings", v.bookingId, { ...update, vendor_cost: undefined });
  if (b.status === "confirmed") {
    const moved = await moveBookingAction({ bookingId: v.bookingId, to: "assigned", notify: false });
    if (!moved.ok) return moved;
  }
  refreshBooking(v.bookingId);
  const voucher = await shareLinkAction({ type: "voucher", id: v.bookingId });
  if (!voucher.ok || !voucher.data) return { ok: true };
  return { ok: true, data: { number: "", total: null, url: voucher.data.url, message: await tripMessage(v.bookingId, voucher.data.url, "assigned"), phone: voucher.data.phone } };
}

/** What the customer gets about their vehicle: the trip, the vehicle, the driver and the booking voucher link. */
async function tripMessage(bookingId: string, voucherUrl: string, moment: "assigned" | "started") {
  const [{ data: b }, { site }] = await Promise.all([
    serviceClient().from("bookings")
      .select("reference, guest_name, journey, driver_name, driver_phone, vehicle_reg, model:vehicle_models(name), vehicle:vehicles(registration_no)")
      .eq("id", bookingId).single(),
    getSettings(),
  ]);
  if (!b) return "";
  const reg = (b.vehicle as unknown as { registration_no: string } | null)?.registration_no || b.vehicle_reg;
  const model = (b.model as unknown as { name: string } | null)?.name;
  const trip = describeJourney(b.journey as Journey).filter(([k]) => k !== "Trip").map(([k, val]) => `${k}: ${val}`);
  return [
    moment === "assigned"
      ? `Hi ${b.guest_name}, here are the vehicle and driver for your booking ${b.reference}.`
      : `Hi ${b.guest_name}, your trip for booking ${b.reference} has started.`,
    ...trip,
    `Vehicle: ${[model, reg].filter(Boolean).join(", ")}`,
    b.driver_name ? `Driver: ${b.driver_name}${b.driver_phone ? `, ${b.driver_phone}` : ""}` : "",
    `Booking voucher: ${voucherUrl}`,
    `For any help, call ${site.phone}.`,
  ].filter(Boolean).join("\n");
}

/** Start trip: the start time and, when known, the opening km. Returns the trip details to send the customer. */
export async function startTripAction(raw: unknown): Promise<Result<Shared>> {
  const admin = await requireAdmin("crm");
  const p = z.object({ bookingId: id, startKm: odometer, startedAt: localTime }).strict().safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: b } = await db.from("bookings").select("status, reference").eq("id", v.bookingId).maybeSingle();
  if (!b) return fail("Booking not found.");
  if (b.status !== "assigned") return fail("Assign the vehicle and driver before starting the trip.");
  const { error } = await db.from("bookings").update({ trip_started_at: ist(v.startedAt), ...(v.startKm != null ? { start_km: v.startKm } : {}) }).eq("id", v.bookingId);
  if (error) return fail(dbError(error.message, "Could not save the start of the trip."));
  const moved = await moveBookingAction({ bookingId: v.bookingId, to: "in_progress", notify: false });
  if (!moved.ok) return moved;
  await audit(admin, "start_trip", "bookings", v.bookingId, { startKm: v.startKm });
  const voucher = await shareLinkAction({ type: "voucher", id: v.bookingId });
  if (!voucher.ok || !voucher.data) return { ok: true };
  return { ok: true, data: { number: b.reference, total: null, url: voucher.data.url, message: await tripMessage(v.bookingId, voucher.data.url, "started"), phone: voucher.data.phone } };
}

const expenseSchema = z.object({
  kind: z.enum(["toll", "parking", "permit", "other"]),
  amount: z.coerce.number().positive("More than 0").max(1_000_000, "Too large"),
  paidBy: z.enum(["company", "driver", "vendor", "customer"]),
  bill: z.boolean(),
}).strict();

const PAID_BY = { company: "Paid by our office", driver: "Paid by our driver", vendor: "Paid by the vendor", customer: "Paid by the customer" } as const;

/**
 * Complete trip: the end time and closing km, extra km and extra hours (waiting time on other trips) at their rates,
 * and the trip's expenses with who paid each. Billed ones go on the final invoice; what a vendor paid or adds is owed
 * to them; what we or our driver paid is our cost. The booking is marked completed before the extras are saved, so a
 * retry can't double them.
 */
export async function completeTripAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({
    bookingId: id,
    endKm: odometer,
    endedAt: localTime,
    extraKm: z.coerce.number().min(0).max(100_000).default(0),
    extraKmRate: money.default(0),
    waitingHours: z.coerce.number().min(0).max(240).default(0),
    waitingRate: money.default(0),
    vendorExtra: money.default(0),
    expenses: z.array(expenseSchema).max(30).default([]),
  }).strict().safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: b } = await db.from("bookings").select("status, start_km, vendor_id, service_type, trip_type").eq("id", v.bookingId).maybeSingle();
  if (!b) return fail("Booking not found.");
  // A local rental's hours over its package are billed as extra hours; on other trips they're waiting time.
  const hourKind = (b.service_type ?? b.trip_type) === "local" ? "extra_hour" : "waiting";
  if (b.status !== "in_progress") return fail("Start the trip before completing it.");
  if (b.start_km != null && v.endKm != null && v.endKm < b.start_km) return fail("The closing km must be more than the opening km.", { endKm: `More than ${b.start_km}` });
  if (v.expenses.some((x) => x.paidBy === "vendor") && !b.vendor_id) return fail("This trip has no vendor. Choose who paid.");
  const vendors = can(admin.role, "vendors");
  const row = (kind: string, qty: number, rate: number, bill: boolean, costTo: string, description: string) => ({
    booking_id: v.bookingId, kind, qty, rate, amount: Math.round(qty * rate * 100) / 100, bill_customer: bill, cost_to: costTo,
    description, created_by: admin.email,
  });
  const rows = [
    ...(v.extraKm > 0 && v.extraKmRate > 0 ? [row("extra_km", v.extraKm, v.extraKmRate, true, "none", `${v.extraKm} km × ₹${v.extraKmRate}`)] : []),
    ...(v.waitingHours > 0 && v.waitingRate > 0 ? [row(hourKind, v.waitingHours, v.waitingRate, true, "none", `${v.waitingHours} hours × ₹${v.waitingRate}`)] : []),
    ...(v.vendorExtra > 0 && b.vendor_id && vendors ? [row("other", 1, v.vendorExtra, false, "vendor", "Vendor's extra charge for this trip")] : []),
    ...v.expenses.map((x) => {
      // Customer paid it themselves: a record only, neither billed nor our cost.
      const costTo = x.paidBy === "customer" ? "none" : x.paidBy === "vendor" ? (vendors ? "vendor" : "none") : "company";
      return row(x.kind, 1, x.amount, x.paidBy !== "customer" && x.bill, costTo, PAID_BY[x.paidBy]);
    }),
  ];
  const { error } = await db.from("bookings").update({ trip_ended_at: ist(v.endedAt), ...(v.endKm != null ? { end_km: v.endKm } : {}) }).eq("id", v.bookingId);
  if (error) return fail(dbError(error.message, "Could not save the end of the trip."));
  const moved = await moveBookingAction({ bookingId: v.bookingId, to: "completed", notify: false });
  if (!moved.ok) return moved;
  await audit(admin, "complete_trip", "bookings", v.bookingId, { endKm: v.endKm, charges: rows.length });
  if (rows.length) {
    const { error: chargesError } = await db.from("booking_charges").insert(rows);
    if (chargesError) return fail("The trip is completed, but the extras couldn't be saved. Add them under Money.");
  }
  refreshBooking(v.bookingId);
  return { ok: true };
}
