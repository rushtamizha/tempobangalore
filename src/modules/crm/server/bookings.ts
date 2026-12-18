import "server-only";
import { randomUUID } from "node:crypto";
import { serviceClient } from "@/lib/supabase/admin";
import { hashToken, newToken } from "@/lib/security/tokens";
import type { AdminIdentity } from "@/modules/auth/guard";
import { can, type Role } from "@/modules/auth/permissions";
import { indianMobile } from "@/modules/bookings/schemas";
import { isoToIst, istToISO, journeyFromTrip, tripFromJourney, tripTypeFor, type ServiceType, type TripForm } from "../shared";
import { compareDriverRates, compareVendorRates } from "./compare";
import { num } from "./common";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

export const normalisePhone = (raw: string) => {
  const p = indianMobile.safeParse(raw);
  return p.success ? p.data : raw.replace(/[^\d+]/g, "");
};

export interface CustomerInput {
  name: string;
  phone: string;
  email: string;
  company: string;
  address: string;
  gstin: string;
  state: string;
  stateCode: string;
}

/** Find the customer by mobile number, or add them. Billing details fill gaps and never wipe saved ones. */
export async function upsertLead(c: CustomerInput): Promise<string> {
  const db = serviceClient();
  const phone = normalisePhone(c.phone);
  const { data: found } = await db.from("guest_leads").select("id, email, company, billing_address, gstin, state, state_code").eq("phone", phone).maybeSingle();
  // Nobody types a state code: a GSTIN starts with it, and customers without one are billed in our own state.
  const billing = {
    company: c.company || undefined, billing_address: c.address || undefined, gstin: c.gstin || undefined,
    state: c.gstin ? c.state || undefined : undefined, state_code: /^\d{2}/.test(c.gstin) ? c.gstin.slice(0, 2) : undefined,
  };
  if (found) {
    await db.from("guest_leads").update({ email: found.email ?? (c.email || null), ...billing, last_seen_at: new Date().toISOString() }).eq("id", found.id);
    return found.id;
  }
  const { data, error } = await db.from("guest_leads").insert({ full_name: c.name, phone, email: c.email || null, ...billing }).select("id").single();
  if (error || !data) throw new Error(`Could not save the customer: ${error?.message}`);
  return data.id;
}

/** Default end time when staff leave it empty: package hours for local trips, 4 hours for airport, else 14. */
function defaultEnd(service: ServiceType, t: TripForm) {
  const start = new Date(istToISO(t.startAt)).getTime();
  const hours = tripTypeFor(service, t.startAt, t.startAt) === "local" ? Number(t.packageKey.split("-")[0]) || 8 : service === "airport" ? 4 : 14;
  return new Date(start + hours * 3_600_000).toISOString();
}

export interface NewBooking {
  customer: CustomerInput;
  serviceType: ServiceType;
  modelId: string;
  trip: TripForm;
  customerTotal: number | null;
  source: string;
  notes: string;
  isTest: boolean;
  enquiryId?: string | null;
  quotationId?: string | null;
  confirm: boolean;
}

/** Bookings taken by phone, WhatsApp, walk-in, or converted from an enquiry or quotation. */
export async function createStaffBooking(input: NewBooking, actor: AdminIdentity): Promise<{ id: string; reference: string }> {
  const db = serviceClient();
  const leadId = await upsertLead(input.customer);
  const { data: reference, error: refErr } = await db.rpc("next_booking_reference");
  if (refErr || !reference) throw new Error(`Could not create a booking reference: ${refErr?.message}`);
  const t = input.trip;
  const startAt = istToISO(t.startAt);
  const endAt = t.endAt ? istToISO(t.endAt) : defaultEnd(input.serviceType, t);
  const capturedAt = new Date().toISOString();
  const row = {
    reference,
    view_token_hash: hashToken(newToken()),
    idempotency_key: randomUUID(),
    enquiry_id: input.enquiryId ?? null,
    lead_id: leadId,
    model_id: input.modelId,
    trip_type: tripTypeFor(input.serviceType, t.startAt, t.endAt || t.startAt),
    service_type: input.serviceType,
    journey: journeyFromTrip(input.serviceType, t),
    trip_details: t.extra ?? {},
    start_at: startAt,
    end_at: endAt < startAt ? startAt : endAt,
    guest_name: input.customer.name,
    guest_phone: normalisePhone(input.customer.phone),
    contact_email: input.customer.email || "",
    pickup_address: t.pickup || "To be confirmed",
    passenger_count: t.passengers,
    notes: input.notes || null,
    fare_snapshot: { fare: { kind: "quote", reason: "Price agreed by our team", couponError: null, calculatedAt: capturedAt }, capturedAt },
    fare_total: input.customerTotal,
    customer_total: input.customerTotal,
    is_custom_quote: input.customerTotal == null,
    consent_at: capturedAt,
    source: input.source,
    created_by: actor.email,
    is_test: input.isTest,
    quotation_id: input.quotationId ?? null,
    billing_name: input.customer.company ? input.customer.name : null,
    billing_company: input.customer.company || null,
    billing_address: input.customer.address || null,
    billing_gstin: input.customer.gstin || null,
    billing_state: input.customer.state || null,
    billing_state_code: input.customer.stateCode || null,
  };
  const { data: booking, error } = await db.from("bookings").insert(row).select("id, reference").single();
  if (error || !booking) throw new Error(`Could not save the booking: ${error?.message}`);

  await db.from("booking_events").insert({ booking_id: booking.id, to_status: "pending_confirmation", note: `Booking added by ${actor.name}`, actor_email: actor.email });
  const { data: lead } = await db.from("guest_leads").select("booking_count").eq("id", leadId).single();
  await db.from("guest_leads").update({ booking_count: num(lead?.booking_count) + 1 }).eq("id", leadId);
  if (input.enquiryId) await db.from("enquiries").update({ status: "converted" }).eq("id", input.enquiryId);
  // The quotation turns Accepted with the customer's yes. Until then the booking waits under Quoted.
  if (input.quotationId) await db.from("quotations").update({ booking_id: booking.id, ...(input.confirm && { status: "accepted" }) }).eq("id", input.quotationId);
  if (input.confirm) await db.rpc("move_booking", { p_booking: booking.id, p_to: "confirmed", p_actor: actor.email, p_note: "Confirmed when the booking was added" });
  return booking;
}

/**
 * A booking request follows its quotation until the customer says yes: the price and vehicle always, and the trip when
 * it changed on the quotation. A confirmed booking keeps what was agreed.
 */
export async function followQuotation(bookingId: string, q: { total: number; modelId: string | null; serviceType: ServiceType; trip: TripForm | null }) {
  const t = q.trip;
  let trip = {};
  if (t?.startAt) {
    const startAt = istToISO(t.startAt);
    const endAt = t.endAt ? istToISO(t.endAt) : defaultEnd(q.serviceType, t);
    trip = {
      trip_type: tripTypeFor(q.serviceType, t.startAt, t.endAt || t.startAt), service_type: q.serviceType,
      journey: journeyFromTrip(q.serviceType, t), trip_details: t.extra ?? {}, start_at: startAt, end_at: endAt < startAt ? startAt : endAt,
      pickup_address: t.pickup || "To be confirmed", passenger_count: t.passengers,
    };
  }
  const { error } = await serviceClient().from("bookings")
    .update({ customer_total: q.total, ...(q.modelId && { model_id: q.modelId }), ...trip })
    .eq("id", bookingId).eq("status", "pending_confirmation");
  if (error) console.error("A booking request couldn't follow its quotation", error.message);
}

/** Everything the booking screen shows. What a role may not see is left out here, not just hidden on screen. */
export async function getBookingWorkspace(id: string, role: Role) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = serviceClient();
  const seesVendors = can(role, "vendors");
  const seesProfit = can(role, "finance");
  const { data: b } = await db.from("bookings")
    .select(`*, model:vehicle_models(id, name, seats), vehicle:vehicles(id, registration_no),
      lead:guest_leads(id, full_name, phone, email, booking_count, company, billing_address, gstin, state, state_code),
      passengers:booking_passengers(full_name, age),
      events:booking_events(id, from_status, to_status, note, created_at, actor_email),
      vendor:vendors(id, name, phone), quotation:quotations!bookings_quotation_fk(id, number, total)`)
    .eq("id", id).maybeSingle();
  if (!b) return null;
  const [emails, units, busy, charges, payments, documents, tasks, finance, vendorPayments, vendors, drivers, staff] = await Promise.all([
    db.from("email_outbox").select("id, to_email, subject, status, attempts, last_error, sent_at, created_at").eq("booking_id", id).order("created_at"),
    // Our own vehicles of this type, every vendor's vehicles (vendor roles only), and whatever is assigned now.
    db.from("vehicles").select("id, registration_no, status, vendor_id, driver_id, model:vehicle_models(name)")
      .or([`and(model_id.eq.${b.model_id},vendor_id.is.null)`, ...(seesVendors ? ["vendor_id.not.is.null"] : []), ...(b.vehicle_id ? [`id.eq.${b.vehicle_id}`] : [])].join(","))
      .order("registration_no"),
    db.from("bookings").select("vehicle_id, reference").in("status", ["confirmed", "assigned", "in_progress"]).neq("id", id)
      .not("vehicle_id", "is", null).lte("start_at", b.end_at).gte("end_at", b.start_at),
    db.from("booking_charges").select("id, kind, description, qty, rate, amount, bill_customer, cost_to, created_at").eq("booking_id", id).order("created_at"),
    db.from("payments").select("id, kind, amount, paid_on, mode, reference, notes, receipt_number, share_token, document_id, voided_at, void_reason, created_by").eq("booking_id", id).order("paid_on").order("created_at"),
    db.from("documents").select("id, kind, number, status, doc_date, total, parent_id, share_token, issued_at, cancel_reason, created_at, purpose:data->>purpose").eq("booking_id", id).order("created_at"),
    db.from("tasks").select("id, title, kind, priority, status, due_at, assigned_to, completed_at").eq("booking_id", id).order("due_at", { nullsFirst: false }),
    db.from("booking_finance").select("*").eq("booking_id", id).maybeSingle(),
    seesVendors ? db.from("vendor_payments").select("id, vendor_id, amount, paid_on, mode, reference, notes, voided_at, void_reason").eq("booking_id", id).order("paid_on") : Promise.resolve({ data: [] }),
    seesVendors ? db.from("vendors").select("id, name, phone, whatsapp").eq("is_active", true).order("name") : Promise.resolve({ data: [] }),
    db.from("drivers").select("id, full_name, phone, vendor_id").eq("is_active", true).order("full_name"),
    db.from("staff_users").select("id, full_name").eq("is_active", true).order("full_name"),
  ]);
  const conflicts = new Map((busy.data ?? []).map((x) => [x.vehicle_id as string, x.reference as string]));
  // What each vendor, and each of our own drivers with each of their vehicles, would charge for this trip, from
  // their saved prices (vendor roles only).
  let vendorPrices: { vendorId: string; cost: number | null; reason: string | null }[] = [];
  let driverPrices: { driverId: string; vehicleId: string; cost: number | null }[] = [];
  if (seesVendors) {
    try {
      const trip = tripFromJourney(b.journey, b.pickup_address);
      if (!trip.startAt) trip.startAt = isoToIst(b.start_at);
      if (!trip.endAt) trip.endAt = isoToIst(b.end_at);
      const fare = (b.fare_snapshot as { fare?: { kind?: string; distanceKm?: number | null; airportKm?: number | null } } | null)?.fare;
      const input = {
        modelId: b.model_id, serviceType: (b.service_type ?? b.trip_type) as ServiceType, trip,
        distanceKm: fare?.kind === "priced" && (fare.distanceKm || fare.airportKm) ? Number(fare.distanceKm || fare.airportKm) : null,
      };
      const [cmp, drivers] = await Promise.all([
        compareVendorRates(input),
        compareDriverRates(input).catch((e: unknown) => { console.error("Driver prices unavailable", e instanceof Error ? e.message : e); return []; }),
      ]);
      vendorPrices = cmp.rows.map((r) => ({ vendorId: r.vendorId, cost: r.cost, reason: r.reason }));
      driverPrices = drivers.map((r) => ({ driverId: r.driverId, vehicleId: r.vehicleId, cost: r.cost }));
    } catch (e) {
      console.error("Vendor prices unavailable", e instanceof Error ? e.message : e);
    }
  }
  const f = (finance.data ?? {}) as Record<string, unknown>;
  const money = {
    expectedTotal: num(f.expected_total), billed: num(f.billed), received: num(f.received), refunded: num(f.refunded), balanceDue: num(f.balance_due),
    ...(seesVendors ? { vendorPayable: num(f.vendor_payable), vendorPaid: num(f.vendor_paid), vendorBalance: num(f.vendor_balance), driverPaid: num(f.driver_paid) } : {}),
    ...(seesProfit ? { revenue: num(f.revenue), companyCost: num(f.company_cost), profit: num(f.profit) } : {}),
  };
  const booking = { ...b } as Record<string, any>;
  if (!seesVendors) { delete booking.vendor_cost; delete booking.vendor; delete booking.vendor_id; }
  return {
    booking,
    emails: emails.data ?? [],
    vehicles: (units.data ?? []).map((u) => ({
      id: u.id as string, registration_no: u.registration_no as string, status: u.status as string,
      vendor_id: seesVendors ? ((u.vendor_id as string | null) ?? null) : null,
      model: (u.model as unknown as { name: string } | null)?.name ?? null,
      conflict: conflicts.get(u.id) ?? null,
      /** The driver who usually drives it (Drivers → their vehicles). */
      driver_id: (u.driver_id as string | null) ?? null,
    })),
    // Costs the customer doesn't pay are only shown to roles that see vendor costs.
    charges: (charges.data ?? []).filter((c) => seesVendors || c.bill_customer).map((c) => (seesVendors ? c : { ...c, cost_to: "none" })),
    payments: payments.data ?? [],
    documents: documents.data ?? [],
    tasks: tasks.data ?? [],
    money,
    vendorPayments: vendorPayments.data ?? [],
    vendors: vendors.data ?? [],
    drivers: drivers.data ?? [],
    staff: staff.data ?? [],
    vendorPrices,
    driverPrices,
    can: { vendors: seesVendors, finance: seesProfit, billing: can(role, "billing") },
  };
}

export type BookingWorkspace = NonNullable<Awaited<ReturnType<typeof getBookingWorkspace>>>;
