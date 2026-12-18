"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { audit } from "@/modules/admin/audit";
import { purgeBooking } from "@/modules/admin/purge";
import { processOutbox } from "@/modules/email/outbox";
import { alertStaffBooking } from "@/modules/telegram/alerts";
import { SERVICE_TYPES, type TripForm } from "../shared";
import { createStaffBooking, normalisePhone } from "../server/bookings";
import { dbError, fail, invalid, refreshBooking, type Result } from "../server/common";
import { customerSchema, tripFormSchema } from "../schemas";
import { deleteEnquiryAction } from "./enquiries";

const id = z.string().uuid();
const money = z.coerce.number().min(0, "Can't be negative").max(10_000_000, "Too large");
const optText = (max: number) => z.string().trim().max(max).optional().default("");

const moveSchema = z.object({
  bookingId: id,
  to: z.enum(["confirmed", "assigned", "in_progress", "completed", "cancelled", "declined"]),
  note: z.string().trim().max(1000).optional(),
  notify: z.boolean().default(false),
  cancellationReason: z.string().trim().max(500).optional(),
  cancellationCharge: money.optional(),
}).strict();

/** Every status change goes through move_booking, which checks the allowed path and logs who did it. */
export async function moveBookingAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = moveSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const { bookingId, to, note, notify } = p.data;
  if (to === "cancelled" && !p.data.cancellationReason) return fail("Add the reason for cancelling.", { cancellationReason: "Required" });
  const db = serviceClient();
  const { error } = await db.rpc("move_booking", { p_booking: bookingId, p_to: to, p_actor: admin.email, p_note: note || p.data.cancellationReason || null });
  if (error) return fail(dbError(error.message, "Could not update the booking."));
  // A quotation sent from this booking follows it: confirming means the customer said yes, declining means no.
  if (to === "confirmed" || to === "declined") {
    await db.from("quotations").update({ status: to === "confirmed" ? "accepted" : "rejected" }).eq("booking_id", bookingId).in("status", ["draft", "sent"]);
  }
  if (to === "cancelled" || to === "declined") {
    await db.from("bookings").update({ cancellation_reason: p.data.cancellationReason || null, cancellation_charge: p.data.cancellationCharge ?? null }).eq("id", bookingId);
  }
  await audit(admin, `booking_${to}`, "bookings", bookingId, { note, reason: p.data.cancellationReason, charge: p.data.cancellationCharge });
  if (notify && to !== "in_progress") {
    const { queueStatusEmail } = await import("@/modules/bookings/admin-service");
    await queueStatusEmail(bookingId, to, note ?? null);
    after(() => processOutbox(5).catch((e) => console.error(e)));
  }
  refreshBooking(bookingId);
  return { ok: true };
}

const gstin = z.string().trim().toUpperCase().refine((v) => v === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "Check the GSTIN (15 characters)");
const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time").or(z.literal(""));

const saveSchema = z.object({
  bookingId: id,
  serviceType: z.enum(SERVICE_TYPES as [string, ...string[]]),
  passengerCount: z.coerce.number().int().min(1).max(100).nullable(),
  customerTotal: money.nullable(),
  billingName: optText(120),
  billingCompany: optText(120),
  billingAddress: optText(400),
  billingGstin: gstin,
  billingState: optText(40),
  billingStateCode: z.string().trim().refine((v) => v === "" || /^\d{2}$/.test(v), "Two digits"),
  saveToCustomer: z.boolean(),
  tripDetails: z.record(z.string().max(60), z.string().trim().max(600)),
  vendorId: z.string().uuid().nullable().optional(),
  vendorCost: money.nullable().optional(),
  vehicleId: z.string().uuid().nullable(),
  vehicleReg: z.string().trim().toUpperCase().max(20),
  driverId: z.string().uuid().nullable(),
  driverName: z.string().trim().max(80),
  driverPhone: z.string().trim().max(20),
  startKm: z.coerce.number().int().min(0).max(9_999_999).nullable(),
  endKm: z.coerce.number().int().min(0).max(9_999_999).nullable(),
  startedAt: localTime,
  endedAt: localTime,
  internalNotes: z.string().max(5000),
}).strict().superRefine((v, ctx) => {
  if (v.startKm != null && v.endKm != null && v.endKm < v.startKm) ctx.addIssue({ code: "custom", path: ["endKm"], message: "Must be more than the opening reading" });
  if (v.startedAt && v.endedAt && v.endedAt < v.startedAt) ctx.addIssue({ code: "custom", path: ["endedAt"], message: "Must be after the start" });
});

/**
 * The booking screen's one Save: billing details, trip fields printed on documents, vendor, vehicle and driver,
 * kilometre readings and internal notes. Vendor and vendor cost change only for roles with vendor access.
 */
export async function saveBookingAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = saveSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: current } = await db.from("bookings").select("lead_id, trip_details, vehicle_id").eq("id", v.bookingId).maybeSingle();
  if (!current) return fail("Booking not found.");
  let driverName = v.driverName;
  let driverPhone = v.driverPhone;
  if (v.driverId) {
    const { data: d } = await db.from("drivers").select("full_name, phone").eq("id", v.driverId).maybeSingle();
    if (!d) return fail("That driver no longer exists.", { driverId: "Choose again" });
    driverName = d.full_name;
    driverPhone = d.phone;
  }
  if (v.vehicleId) {
    // The vehicle must match who supplies the trip: our own vehicle, or one of the chosen vendor's saved vehicles.
    const { data: veh } = await db.from("vehicles").select("vendor_id, status").eq("id", v.vehicleId).maybeSingle();
    if (!veh) return fail("That vehicle no longer exists.", { vehicleId: "Choose again" });
    const unchanged = current.vehicle_id === v.vehicleId;
    if (!unchanged && veh.status !== "active") return fail("That vehicle isn't active.", { vehicleId: "Choose another" });
    if (can(admin.role, "vendors")) {
      if (veh.vendor_id && veh.vendor_id !== v.vendorId) return fail("That vehicle belongs to a different vendor.", { vehicleId: "Choose again" });
      if (!veh.vendor_id && v.vendorId) return fail("That's one of our own vehicles, but a vendor is chosen.", { vehicleId: "Choose again" });
    } else if (veh.vendor_id && !unchanged) {
      return fail("Choose one of our own vehicles.", { vehicleId: "Choose again" });
    }
  }
  const ts = (x: string) => (x ? new Date(`${x}:00+05:30`).toISOString() : null);
  const update: Record<string, unknown> = {
    service_type: v.serviceType, passenger_count: v.passengerCount, customer_total: v.customerTotal,
    billing_name: v.billingName || null, billing_company: v.billingCompany || null, billing_address: v.billingAddress || null,
    // The state code comes from the GSTIN (its first two digits). Without a GSTIN the customer is billed in our state.
    billing_gstin: v.billingGstin || null, billing_state: v.billingGstin ? v.billingState || null : null,
    billing_state_code: v.billingGstin ? v.billingGstin.slice(0, 2) : null,
    trip_details: Object.fromEntries(Object.entries({ ...(current.trip_details ?? {}), ...v.tripDetails }).filter(([, x]) => x !== "")),
    vehicle_id: v.vehicleId, vehicle_reg: v.vehicleId ? null : v.vehicleReg || null,
    driver_id: v.driverId, driver_name: driverName || null, driver_phone: driverPhone ? normalisePhone(driverPhone) : null,
    start_km: v.startKm, end_km: v.endKm, trip_started_at: ts(v.startedAt), trip_ended_at: ts(v.endedAt),
    internal_notes: v.internalNotes || null,
  };
  if (can(admin.role, "vendors")) {
    if (v.vendorId !== undefined) update.vendor_id = v.vendorId;
    if (v.vendorCost !== undefined) update.vendor_cost = v.vendorCost;
  }
  const { error } = await db.from("bookings").update(update).eq("id", v.bookingId);
  if (error) return fail(dbError(error.message, "Could not save the booking."));
  if (v.saveToCustomer && (v.billingCompany || v.billingAddress || v.billingGstin)) {
    await db.from("guest_leads").update({
      company: v.billingCompany || null, billing_address: v.billingAddress || null, gstin: v.billingGstin || null,
      state: v.billingState || null, state_code: v.billingStateCode || null,
    }).eq("id", current.lead_id);
  }
  await audit(admin, "update", "bookings", v.bookingId, { ...update, internal_notes: undefined });
  refreshBooking(v.bookingId);
  return { ok: true };
}

const chargeSchema = z.object({
  bookingId: id,
  kind: z.enum(["extra_km", "extra_hour", "driver_allowance", "night_allowance", "toll", "parking", "permit", "waiting", "other"]),
  description: optText(200),
  qty: z.coerce.number().min(0.01, "More than 0").max(100_000),
  rate: money,
  billCustomer: z.boolean(),
  costTo: z.enum(["none", "vendor", "company"]),
}).strict();

export async function addChargeAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = chargeSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  // Sales can only add charges the customer pays; what we owe a vendor is set by vendor-access roles.
  const costTo = can(admin.role, "vendors") ? v.costTo : "none";
  if (!v.billCustomer && costTo === "none") return fail("Choose who pays this charge.");
  const row = {
    booking_id: v.bookingId, kind: v.kind, description: v.description || null, qty: v.qty, rate: v.rate,
    amount: Math.round(v.qty * v.rate * 100) / 100, bill_customer: v.billCustomer, cost_to: costTo, created_by: admin.email,
  };
  const { error } = await serviceClient().from("booking_charges").insert(row);
  if (error) return fail("Could not add the charge.");
  await audit(admin, "add_charge", "booking_charges", v.bookingId, row);
  refreshBooking(v.bookingId);
  return { ok: true };
}

export async function deleteChargeAction(chargeId: string): Promise<Result> {
  const admin = await requireAdmin("crm");
  if (!id.safeParse(chargeId).success) return fail("Invalid charge.");
  const db = serviceClient();
  const { data: c } = await db.from("booking_charges").select("booking_id, bill_customer, cost_to").eq("id", chargeId).maybeSingle();
  if (!c) return fail("Charge not found.");
  if (c.cost_to !== "none" && !can(admin.role, "vendors")) return fail("This charge includes a vendor cost. Ask the owner or accounts to remove it.");
  const { error } = await db.from("booking_charges").delete().eq("id", chargeId);
  if (error) return fail("Could not remove the charge.");
  await audit(admin, "delete_charge", "booking_charges", chargeId, c);
  refreshBooking(c.booking_id);
  return { ok: true };
}

/**
 * Delete a booking (owner only), whatever its status. Its invoices and other documents, payments, vendor and driver
 * payments, quotation, tasks and history go with it, and so do the enquiry and the customer when nothing else of
 * theirs is left. Its emails stay in Email logs.
 */
export async function deleteBookingAction(bookingId: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!id.safeParse(bookingId).success) return fail("Invalid booking.");
  const db = serviceClient();
  const { data: b } = await db.from("bookings").select("id, reference, status, enquiry_id, lead_id").eq("id", bookingId).maybeSingle();
  if (!b) return fail("This booking is already deleted.");
  const failed = await purgeBooking(bookingId);
  if (failed) return fail(failed);
  await audit(admin, "delete", "bookings", bookingId, { reference: b.reference, status: b.status });
  // The enquiry behind it (and the customer) goes too when nothing else is linked; otherwise only the customer check runs.
  // An enquiry that another booking was also made from stays with that booking.
  const { count: sameEnquiry } = b.enquiry_id
    ? await db.from("bookings").select("id", { count: "exact", head: true }).eq("enquiry_id", b.enquiry_id)
    : { count: 0 };
  if (b.enquiry_id && !sameEnquiry) {
    await deleteEnquiryAction(b.enquiry_id);
  } else if (b.lead_id) {
    const [{ count: e }, { count: k }, { count: q }] = await Promise.all([
      db.from("enquiries").select("id", { count: "exact", head: true }).eq("lead_id", b.lead_id),
      db.from("bookings").select("id", { count: "exact", head: true }).eq("lead_id", b.lead_id),
      db.from("quotations").select("id", { count: "exact", head: true }).eq("lead_id", b.lead_id),
    ]);
    if (!e && !k && !q) await db.from("guest_leads").delete().eq("id", b.lead_id);
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

const newBookingSchema = z.object({
  customer: customerSchema,
  serviceType: z.enum(SERVICE_TYPES as [string, ...string[]]),
  modelId: z.string().uuid("Choose the vehicle"),
  trip: tripFormSchema,
  customerTotal: money.nullable(),
  source: z.enum(["phone", "whatsapp", "email", "walk_in", "referral", "website"]),
  notes: optText(2000),
  isTest: z.boolean(),
  confirm: z.boolean(),
  enquiryId: z.string().uuid().nullable().optional(),
}).strict();

export async function createBookingAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = newBookingSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  try {
    const b = await createStaffBooking({ ...p.data, serviceType: p.data.serviceType as never, trip: p.data.trip as TripForm, enquiryId: p.data.enquiryId ?? null }, admin);
    await audit(admin, "create", "bookings", b.id, { reference: b.reference, source: p.data.source, test: p.data.isTest });
    // Everyone connected in Admin → Telegram alerts hears about it, as with a booking request from the website.
    after(() => alertStaffBooking(b.id, admin.name));
    return { ok: true, id: b.id };
  } catch (e) {
    console.error(e);
    return fail(dbError(e instanceof Error ? e.message : "", "Could not create the booking."));
  }
}
