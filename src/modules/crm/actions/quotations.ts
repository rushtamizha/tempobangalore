"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin, type AdminIdentity } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { audit } from "@/modules/admin/audit";
import { computeTotals, documentSeries } from "../documents/model";
import { customerSchema, termsSchema, tripFormSchema } from "../schemas";
import { getBillingSettings, saveDefaultTerms } from "../server/billing";
import { createStaffBooking, followQuotation, normalisePhone, upsertLead } from "../server/bookings";
import { dbError, fail, invalid, nextNumber, refreshBooking, releaseNumber, type Result } from "../server/common";
import { SERVICE_TYPES, isoToIst, tripFromJourney, type ServiceType, type TripForm, tripFormFrom } from "../shared";
import { shareLinkAction } from "./documents";

const id = z.string().uuid();
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const lineSchema = z.object({
  label: z.string().trim().min(1, "Add a description").max(200),
  detail: z.string().trim().max(200).optional().default(""),
  qty: z.coerce.number().min(0).max(100_000).nullable().optional(),
  rate: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  amount: z.coerce.number().min(0).max(10_000_000),
}).strict();

const quotationSchema = z.object({
  id: id.nullable(),
  enquiryId: id.nullable(),
  customer: customerSchema,
  serviceType: z.enum(SERVICE_TYPES as [string, ...string[]]),
  modelId: z.string().uuid("Choose the vehicle").nullable(),
  trip: tripFormSchema,
  lines: z.array(lineSchema).min(1, "Add at least one line").max(30),
  discount: z.coerce.number().min(0).max(10_000_000),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  notes: z.string().trim().max(2000).default(""),
  /** The terms printed on this quotation. The form starts them from the default quotation terms in Billing. */
  terms: termsSchema.optional(),
  /** The owner can make these terms the default for new quotations from the same screen. */
  saveTermsAsDefault: z.boolean().optional(),
  isTest: z.boolean(),
}).strict();

/** A quotation's own terms live in its trip data. Quotations saved before that print the current default terms. */
const termsOf = (trip: unknown): string[] | null => {
  const t = (trip as { terms?: unknown } | null)?.terms;
  return Array.isArray(t) ? t.map(String) : null;
};

/** "Use these terms for future quotations too": the owner only, because the defaults belong to Billing. */
async function keepTermsAsDefault(admin: AdminIdentity, v: { terms?: string[]; saveTermsAsDefault?: boolean }) {
  if (!v.saveTermsAsDefault || !v.terms || !can(admin.role, "system")) return;
  if (!(await saveDefaultTerms("quotationTerms", v.terms))) return;
  await audit(admin, "update", "settings", "billing", { quotationTerms: v.terms });
  revalidatePath("/admin/billing");
}

type QuotationInput = z.infer<typeof quotationSchema>;

/** Save a quotation. It gets its number when first saved; prices include GST when the business is registered. */
export async function saveQuotationAction(raw: unknown): Promise<Result> {
  return saveQuotation(await requireAdmin("crm"), raw, true);
}

/** The journey part of a quotation's trip, to tell whether a booking request has to follow a change. */
const tripKey = (service: unknown, trip: unknown) => {
  const t = tripFormFrom(trip);
  return JSON.stringify([service, t.pickup, t.destination, t.startAt, t.endAt, t.direction, t.airport, t.terminal, t.packageKey, t.passengers]);
};

/**
 * A quotation with a vehicle and a trip date goes on the Bookings list under Quoted, linked both ways, so the trip moves
 * through the same steps as a booking made first. If that fails the quotation stays saved, and its page offers
 * Add to bookings.
 */
async function addQuotedBooking(admin: AdminIdentity, quotationId: string, v: QuotationInput, total: number) {
  if (!v.modelId || !v.trip.startAt) return;
  const db = serviceClient();
  const { data: e } = v.enquiryId ? await db.from("enquiries").select("source").eq("id", v.enquiryId).maybeSingle() : { data: null };
  try {
    const b = await createStaffBooking({
      customer: v.customer, serviceType: v.serviceType as ServiceType, modelId: v.modelId, trip: v.trip, customerTotal: total,
      source: e?.source === "website" ? "website" : "phone", notes: v.notes, isTest: v.isTest, enquiryId: v.enquiryId, quotationId, confirm: false,
    }, admin);
    await audit(admin, "create", "bookings", b.id, { reference: b.reference, quotation: quotationId });
    revalidatePath("/admin/bookings");
    if (v.enquiryId) revalidatePath(`/admin/enquiries/${v.enquiryId}`);
  } catch (err) {
    console.error("The quotation is saved, but its booking request couldn't be added", err);
  }
}

/** `addBooking` is off only when the quotation is made from a booking, which links it itself. */
async function saveQuotation(admin: AdminIdentity, raw: unknown, addBooking: boolean): Promise<Result> {
  const p = quotationSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const subtotal = v.lines.reduce((s, l) => s + l.amount, 0);
  if (v.discount > subtotal) return fail("The discount is more than the lines add up to.", { discount: "Too much" });
  const db = serviceClient();
  const settings = await getBillingSettings();
  const rate = settings.gstRegistered ? settings.gstRate : 0;
  const t = computeTotals(v.lines.map((l) => ({ ...l, detail: l.detail || undefined })), v.discount, { registered: settings.gstRegistered, rate, intraState: true });
  const leadId = await upsertLead(v.customer);
  const fields = {
    enquiry_id: v.enquiryId, lead_id: leadId, customer_name: v.customer.name, customer_phone: normalisePhone(v.customer.phone),
    customer_email: v.customer.email || null, service_type: v.serviceType, model_id: v.modelId,
    trip: { ...v.trip, company: v.customer.company, address: v.customer.address, gstin: v.customer.gstin, ...(v.terms ? { terms: v.terms } : {}) } as Record<string, unknown>,
    lines: v.lines, discount: v.discount, taxable: t.taxable, gst_rate: rate, tax: t.cgst + t.sgst + t.igst, total: t.total,
    valid_until: v.validUntil, notes: v.notes || null, is_test: v.isTest,
  };
  if (v.id) {
    const { data: cur } = await db.from("quotations").select("status, lines, discount, valid_until, notes, trip, model_id, service_type, booking_id").eq("id", v.id).maybeSingle();
    if (!cur) return fail("Quotation not found.");
    if (cur.status === "accepted") return fail("This quotation is accepted and turned into a booking. Make a new quotation for changes.");
    if (!v.terms && termsOf(cur.trip)) fields.trip.terms = termsOf(cur.trip);
    // A change the customer hasn't seen puts a sent (or answered) quotation back to Draft until it is sent again.
    const seen = (q: { lines: unknown; discount: unknown; valid_until: unknown; notes: unknown; trip: unknown; model_id: unknown; service_type: unknown }) => {
      const tr = tripFormFrom(q.trip);
      return JSON.stringify([
        ((q.lines ?? []) as { label: string; detail?: string; amount: number }[]).map((l) => [l.label, l.detail ?? "", Number(l.amount)]),
        Number(q.discount ?? 0), q.valid_until ?? null, q.notes ?? null, q.model_id ?? null, q.service_type,
        [tr.pickup, tr.destination, tr.startAt, tr.endAt, tr.passengers], termsOf(q.trip) ?? settings.quotationTerms,
      ]);
    };
    const backToDraft = seen(cur) !== seen(fields) && ["sent", "rejected", "expired"].includes(cur.status);
    const { error } = await db.from("quotations").update({ ...fields, ...(backToDraft ? { status: "draft" } : {}) }).eq("id", v.id);
    if (error) return fail("Could not save the quotation.");
    if (cur.booking_id) {
      const tripChanged = tripKey(cur.service_type, cur.trip) !== tripKey(v.serviceType, v.trip);
      await followQuotation(cur.booking_id, { total: t.total, modelId: v.modelId, serviceType: v.serviceType as ServiceType, trip: tripChanged ? v.trip : null });
      revalidatePath("/admin/bookings");
    } else if (addBooking && (cur.status === "draft" || cur.status === "sent")) {
      await addQuotedBooking(admin, v.id, v, t.total);
    }
    await audit(admin, "update", "quotations", v.id, { total: t.total, backToDraft });
    await keepTermsAsDefault(admin, v);
    revalidatePath(`/admin/quotations/${v.id}`);
    revalidatePath("/admin/quotations");
    refreshBooking(cur.booking_id);
    return { ok: true, id: v.id };
  }
  let number: string;
  try {
    number = await nextNumber(documentSeries(settings.prefixes.quotation, today(), v.isTest));
  } catch {
    return fail("Could not number the quotation. Try again.");
  }
  const { data, error } = await db.from("quotations").insert({ ...fields, number, status: "draft", created_by: admin.email }).select("id").single();
  if (error || !data) return fail("Could not save the quotation.");
  if (v.enquiryId) await db.from("enquiries").update({ status: "quoted" }).eq("id", v.enquiryId).in("status", ["new", "contacted"]);
  await audit(admin, "create", "quotations", data.id, { number, total: t.total });
  if (addBooking) await addQuotedBooking(admin, data.id, v, t.total);
  await keepTermsAsDefault(admin, v);
  revalidatePath("/admin/quotations");
  return { ok: true, id: data.id };
}

export async function setQuotationStatusAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({ id, status: z.enum(["draft", "sent", "rejected", "expired"]) }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const db = serviceClient();
  const { data: q } = await db.from("quotations").select("status").eq("id", p.data.id).maybeSingle();
  if (!q) return fail("Quotation not found.");
  if (q.status === "accepted") return fail("This quotation is already a booking.");
  const { error } = await db.from("quotations").update({ status: p.data.status }).eq("id", p.data.id);
  if (error) return fail("Could not update the quotation.");
  await audit(admin, `quotation_${p.data.status}`, "quotations", p.data.id, null);
  revalidatePath(`/admin/quotations/${p.data.id}`);
  return { ok: true };
}

/**
 * Delete a quotation made by mistake or no longer wanted. Only the owner can delete one the customer accepted, and
 * the booking keeps its price. A quotation sent from a booking leaves that booking without one, so its Create
 * quotation step comes back, and an enquiry with no quotation left goes back to Contacted. The number is handed back
 * when it was the last one issued.
 */
export async function deleteQuotationAction(quotationId: string): Promise<Result> {
  const admin = await requireAdmin("crm");
  if (!id.safeParse(quotationId).success) return fail("Invalid quotation.");
  const db = serviceClient();
  const { data: q } = await db.from("quotations").select("number, status, booking_id, enquiry_id, total").eq("id", quotationId).maybeSingle();
  if (!q) return fail("This quotation is already deleted.");
  // An accepted quotation is part of a booking's record. The booking keeps its price without it.
  if (q.status === "accepted" && !can(admin.role, "system")) return fail("This quotation became a booking. Only the owner can delete it.");
  const { error } = await db.from("quotations").delete().eq("id", quotationId);
  if (error) return fail(dbError(error.message, "Could not delete the quotation."));
  await releaseNumber(q.number);
  if (q.enquiry_id) {
    const { count } = await db.from("quotations").select("id", { count: "exact", head: true }).eq("enquiry_id", q.enquiry_id);
    if (!count) await db.from("enquiries").update({ status: "contacted" }).eq("id", q.enquiry_id).eq("status", "quoted");
    revalidatePath(`/admin/enquiries/${q.enquiry_id}`);
  }
  await audit(admin, "delete", "quotations", quotationId, { number: q.number, total: q.total, bookingId: q.booking_id, enquiryId: q.enquiry_id });
  refreshBooking(q.booking_id);
  revalidatePath("/admin/quotations");
  return { ok: true };
}

const leadQuoteSchema = z.object({
  enquiryId: id,
  modelId: z.string().uuid("Choose the vehicle"),
  lines: z.array(z.object({
    label: z.string().trim().min(1, "Add what this is for").max(200),
    amount: z.coerce.number().min(0, "Can't be negative").max(10_000_000, "Too large"),
  }).strict()).min(1, "Add the price").max(20),
  offer: z.coerce.number().min(0, "Can't be negative").max(10_000_000, "Too large").nullable(),
  validDays: z.coerce.number().int().min(1).max(90),
  notes: z.string().trim().max(2000).default(""),
  terms: termsSchema.optional(),
  saveTermsAsDefault: z.boolean().optional(),
}).strict();

/**
 * "Create quotation" on a lead. Staff type only the price lines (an amount each, no quantity), an optional offer price
 * and how long it stays valid; the customer and trip come from the enquiry. It is saved as sent, the lead moves to
 * Quoted, and the WhatsApp message and PDF link come back for sharing straight away.
 */
export async function createLeadQuotationAction(raw: unknown): Promise<Result<{ number: string; total: number; url: string; message: string; phone: string }>> {
  const admin = await requireAdmin("crm");
  const p = leadQuoteSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const subtotal = v.lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal <= 0) return fail("Enter the price.", { "lines.0.amount": "Enter the price" });
  if (v.offer != null && v.offer > subtotal) return fail("The offer price is more than the amount.", { offer: "More than the amount" });
  const db = serviceClient();
  const { data: e } = await db.from("enquiries")
    .select("id, trip_type, service_type, journey, pickup_address, passenger_count, capacity, is_test, lead:guest_leads(full_name, phone, email, company, billing_address, gstin)")
    .eq("id", v.enquiryId).maybeSingle();
  if (!e) return fail("Enquiry not found.");
  const lead = e.lead as unknown as { full_name: string; phone: string; email: string | null; company: string | null; billing_address: string | null; gstin: string | null } | null;
  if (!lead) return fail("This enquiry has no customer.");
  const journey = (e.journey ?? null) as Record<string, unknown> | null;
  const trip: TripForm = {
    ...tripFromJourney(journey, e.pickup_address ?? ""),
    passengers: e.passenger_count ?? e.capacity ?? null,
    extra: (journey?.extra as Record<string, string> | undefined) ?? {},
  };
  if (!trip.startAt) return fail("Add the travel date on this enquiry and save it first.");
  if (trip.pickup.trim().length < 2) return fail("Add the pickup place on this enquiry and save it first.");
  const validUntil = new Date(Date.parse(`${today()}T00:00:00Z`) + v.validDays * 86_400_000).toISOString().slice(0, 10);
  const saved = await saveQuotation(admin, {
    id: null, enquiryId: e.id,
    customer: { name: lead.full_name, phone: lead.phone, email: lead.email ?? "", company: lead.company ?? "", address: lead.billing_address ?? "", gstin: lead.gstin ?? "", state: "", stateCode: "" },
    serviceType: (e.service_type ?? e.trip_type ?? "round_trip") as ServiceType,
    modelId: v.modelId, trip,
    lines: v.lines.map((l) => ({ label: l.label, detail: "", amount: l.amount })),
    discount: v.offer != null ? Math.round((subtotal - v.offer) * 100) / 100 : 0,
    validUntil, notes: v.notes, terms: v.terms, saveTermsAsDefault: v.saveTermsAsDefault, isTest: Boolean(e.is_test),
  }, true);
  if (!saved.ok) return saved;
  if (!saved.id) return fail("Could not save the quotation.");
  await db.from("quotations").update({ status: "sent" }).eq("id", saved.id).eq("status", "draft");
  const share = await shareLinkAction({ type: "quotation", id: saved.id });
  if (!share.ok) return fail(`The quotation is saved, but its link couldn't be made: ${share.error}`);
  const { data: q } = await db.from("quotations").select("number, total").eq("id", saved.id).maybeSingle();
  revalidatePath(`/admin/enquiries/${e.id}`);
  revalidatePath("/admin");
  return { ok: true, id: saved.id, data: { number: q?.number ?? "", total: Number(q?.total ?? 0), url: share.data?.url ?? "", message: share.data?.message ?? "", phone: share.data?.phone ?? lead.phone } };
}

const bookingQuoteSchema = leadQuoteSchema.omit({ enquiryId: true }).extend({ bookingId: id });

/** Bookings that can still get a quotation: requests, and confirmed bookings whose trip hasn't started. */
const QUOTABLE = ["pending_confirmation", "confirmed", "assigned"];

/**
 * "Create quotation" on a booking. Same form as on a lead; the customer and trip come from the booking. The quotation
 * is linked to the booking, its total becomes the booking's price (and the vehicle, if staff changed it), and the
 * WhatsApp message and PDF link come back. A request's quotation is saved as sent (the booking shows under Quoted);
 * a booking that is already confirmed has the customer's yes, so its quotation is saved as accepted.
 */
export async function createBookingQuotationAction(raw: unknown): Promise<Result<{ number: string; total: number; url: string; message: string; phone: string }>> {
  const admin = await requireAdmin("crm");
  const p = bookingQuoteSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const subtotal = v.lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal <= 0) return fail("Enter the price.", { "lines.0.amount": "Enter the price" });
  if (v.offer != null && v.offer > subtotal) return fail("The offer price is more than the amount.", { offer: "More than the amount" });
  const db = serviceClient();
  const { data: b } = await db.from("bookings")
    .select("id, status, quotation_id, enquiry_id, model_id, service_type, trip_type, journey, pickup_address, passenger_count, start_at, end_at, is_test, guest_name, guest_phone, contact_email, lead:guest_leads(full_name, phone, email, company, billing_address, gstin)")
    .eq("id", v.bookingId).maybeSingle();
  if (!b) return fail("Booking not found.");
  if (!QUOTABLE.includes(b.status)) {
    return fail(b.status === "cancelled" || b.status === "declined" ? "This booking is closed." : "This trip has started. Change its price under Details instead.");
  }
  if (b.quotation_id) return fail("This booking already has a quotation. Reload the page to send it.");
  const lead = b.lead as unknown as { full_name: string; phone: string; email: string | null; company: string | null; billing_address: string | null; gstin: string | null } | null;
  const journey = (b.journey ?? null) as Record<string, unknown> | null;
  const trip: TripForm = {
    ...tripFromJourney(journey, b.pickup_address ?? ""),
    passengers: b.passenger_count ?? null,
    extra: (journey?.extra as Record<string, string> | undefined) ?? {},
  };
  if (!trip.startAt) trip.startAt = isoToIst(b.start_at);
  if (!trip.endAt && b.trip_type === "round_trip") trip.endAt = isoToIst(b.end_at);
  if (trip.pickup.trim().length < 2) trip.pickup = b.pickup_address || "To be confirmed";
  const validUntil = new Date(Date.parse(`${today()}T00:00:00Z`) + v.validDays * 86_400_000).toISOString().slice(0, 10);
  const saved = await saveQuotation(admin, {
    id: null, enquiryId: b.enquiry_id ?? null,
    customer: {
      name: lead?.full_name ?? b.guest_name, phone: lead?.phone ?? b.guest_phone ?? "", email: lead?.email ?? b.contact_email ?? "",
      company: lead?.company ?? "", address: lead?.billing_address ?? "", gstin: lead?.gstin ?? "", state: "", stateCode: "",
    },
    serviceType: (b.service_type ?? b.trip_type ?? "round_trip") as ServiceType,
    modelId: v.modelId, trip,
    lines: v.lines.map((l) => ({ label: l.label, detail: "", amount: l.amount })),
    discount: v.offer != null ? Math.round((subtotal - v.offer) * 100) / 100 : 0,
    validUntil, notes: v.notes, terms: v.terms, saveTermsAsDefault: v.saveTermsAsDefault, isTest: Boolean(b.is_test),
  }, false);
  if (!saved.ok) return saved;
  if (!saved.id) return fail("Could not save the quotation.");
  const status = b.status === "pending_confirmation" ? "sent" : "accepted";
  const { data: q } = await db.from("quotations").update({ status, booking_id: b.id }).eq("id", saved.id).select("number, total").single();
  const { error } = await db.from("bookings").update({
    quotation_id: saved.id, customer_total: q?.total ?? null, ...(v.modelId !== b.model_id ? { model_id: v.modelId } : {}),
  }).eq("id", b.id);
  if (error) return fail("The quotation is saved, but the booking couldn't be updated with its price. Set the price under Details.");
  const share = await shareLinkAction({ type: "quotation", id: saved.id });
  if (!share.ok) return fail(`The quotation is saved, but its link couldn't be made: ${share.error}`);
  refreshBooking(b.id);
  revalidatePath("/admin/bookings");
  return { ok: true, id: saved.id, data: { number: q?.number ?? "", total: Number(q?.total ?? 0), url: share.data?.url ?? "", message: share.data?.message ?? "", phone: share.data?.phone ?? b.guest_phone ?? "" } };
}

/**
 * Add to bookings: a quotation that isn't on the Bookings list yet (saved before it had a vehicle and a date) becomes a
 * booking request under Quoted, at the quoted price and linked both ways. It is confirmed from the booking.
 */
export async function convertQuotationAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({ id, confirm: z.boolean().default(false) }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const db = serviceClient();
  const { data: q } = await db.from("quotations").select("*, enquiry:enquiries(source)").eq("id", p.data.id).maybeSingle();
  if (!q) return fail("Quotation not found.");
  if (q.status === "accepted" || q.booking_id) return fail("This quotation is already on the Bookings list.");
  if (!q.model_id) return fail("Choose the vehicle on the quotation first.");
  const trip: TripForm = tripFormFrom(q.trip);
  if (!trip.startAt) return fail("Add the trip date and time on the quotation first.");
  try {
    const b = await createStaffBooking({
      customer: { name: q.customer_name, phone: q.customer_phone ?? "", email: q.customer_email ?? "", company: q.trip?.company ?? "", address: q.trip?.address ?? "", gstin: q.trip?.gstin ?? "", state: "", stateCode: "" },
      serviceType: q.service_type as ServiceType, modelId: q.model_id, trip, customerTotal: Number(q.total),
      source: (q.enquiry as { source?: string } | null)?.source === "website" ? "website" : "phone",
      notes: q.notes ?? "", isTest: q.is_test, enquiryId: q.enquiry_id, quotationId: q.id, confirm: p.data.confirm,
    }, admin);
    await audit(admin, "convert", "quotations", q.id, { booking: b.reference });
    revalidatePath(`/admin/quotations/${q.id}`);
    revalidatePath("/admin/bookings");
    return { ok: true, id: b.id };
  } catch (e) {
    console.error(e);
    return fail(dbError(e instanceof Error ? e.message : "", "Could not create the booking."));
  }
}
