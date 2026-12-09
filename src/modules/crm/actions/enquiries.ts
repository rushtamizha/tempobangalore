"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { hashToken, newToken } from "@/lib/security/tokens";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { customerSchema, tripFormSchema } from "../schemas";
import { createStaffBooking, upsertLead } from "../server/bookings";
import { dbError, fail, invalid, num, type Result } from "../server/common";
import { SERVICE_TYPES, journeyFromTrip, tripTypeFor, type ServiceType, type TripForm } from "../shared";

const id = z.string().uuid();

const enquirySchema = z.object({
  id: id.nullable(),
  customer: customerSchema,
  serviceType: z.enum(SERVICE_TYPES as [string, ...string[]]),
  modelId: id.nullable(),
  trip: tripFormSchema,
  notes: z.string().trim().max(2000).default(""),
  status: z.enum(["new", "contacted", "quoted", "converted", "closed", "spam"]),
  assignedTo: id.nullable(),
  nextFollowUpAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).or(z.literal("")),
  lostReason: z.string().trim().max(300).default(""),
  source: z.enum(["phone", "whatsapp", "email", "walk_in", "referral", "website"]).default("phone"),
  isTest: z.boolean(),
}).strict().superRefine((v, ctx) => {
  if (v.status === "closed" && !v.lostReason) ctx.addIssue({ code: "custom", path: ["lostReason"], message: "Say why the enquiry was lost" });
});

/** Enquiries edited with plain fields. Staff can also add phone and walk-in enquiries here. */
export async function saveEnquiryAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = enquirySchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const t = v.trip as TripForm;
  const service = v.serviceType as ServiceType;
  const fields = {
    trip_type: tripTypeFor(service, t.startAt, t.endAt || t.startAt),
    service_type: service,
    journey: { ...journeyFromTrip(service, t), extra: t.extra },
    pickup_address: t.pickup,
    passenger_count: t.passengers,
    model_id: v.modelId,
    notes: v.notes || null,
    status: v.status,
    assigned_to: v.assignedTo,
    next_follow_up_at: v.nextFollowUpAt ? new Date(`${v.nextFollowUpAt}:00+05:30`).toISOString() : null,
    lost_reason: v.status === "closed" ? v.lostReason : null,
  };
  if (v.id) {
    const { data: cur } = await db.from("enquiries").select("lead_id").eq("id", v.id).maybeSingle();
    if (!cur) return fail("Enquiry not found.");
    const { error } = await db.from("enquiries").update(fields).eq("id", v.id);
    if (error) return fail("Could not save the enquiry.");
    await db.from("guest_leads").update({ full_name: v.customer.name, email: v.customer.email || null }).eq("id", cur.lead_id);
    await audit(admin, "update", "enquiries", v.id, fields);
    revalidatePath(`/admin/enquiries/${v.id}`);
    return { ok: true, id: v.id };
  }
  const leadId = await upsertLead(v.customer);
  const { data, error } = await db.from("enquiries").insert({
    ...fields, lead_id: leadId, access_token_hash: hashToken(newToken()), idempotency_key: randomUUID(),
    source: v.source, created_by: admin.email, is_test: v.isTest,
  }).select("id").single();
  if (error || !data) return fail("Could not save the enquiry.");
  const { data: lead } = await db.from("guest_leads").select("enquiry_count").eq("id", leadId).single();
  await db.from("guest_leads").update({ enquiry_count: num(lead?.enquiry_count) + 1 }).eq("id", leadId);
  await audit(admin, "create", "enquiries", data.id, { source: v.source });
  revalidatePath("/admin/enquiries");
  return { ok: true, id: data.id };
}

/**
 * Delete a lead for good (owner only): the enquiry, its follow-up tasks and any quotation not yet booked. A lead that
 * became a booking stays; cancel the booking instead. The customer goes too when nothing else of theirs is left.
 */
export async function deleteEnquiryAction(enquiryId: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!id.safeParse(enquiryId).success) return fail("Invalid lead.");
  const db = serviceClient();
  const { data: e } = await db.from("enquiries").select("id, lead_id, status").eq("id", enquiryId).maybeSingle();
  if (!e) return fail("This lead is already deleted.");
  // What belongs only to this lead goes first. A booking made from it stays, with its quotation, and the notification
  // emails stay in the email log.
  for (const step of [
    () => db.from("tasks").delete().eq("enquiry_id", enquiryId),
    () => db.from("quotations").delete().eq("enquiry_id", enquiryId).is("booking_id", null),
    () => db.from("email_outbox").update({ enquiry_id: null }).eq("enquiry_id", enquiryId),
    () => db.from("enquiries").delete().eq("id", enquiryId),
  ]) {
    const { error } = await step();
    if (error) return fail(dbError(error.message, "Could not delete the lead."));
  }
  if (e.lead_id) {
    const [{ count: enquiries }, { count: bookings }, { count: quotations }] = await Promise.all([
      db.from("enquiries").select("id", { count: "exact", head: true }).eq("lead_id", e.lead_id),
      db.from("bookings").select("id", { count: "exact", head: true }).eq("lead_id", e.lead_id),
      db.from("quotations").select("id", { count: "exact", head: true }).eq("lead_id", e.lead_id),
    ]);
    if (!enquiries && !bookings && !quotations) await db.from("guest_leads").delete().eq("id", e.lead_id);
    else await db.from("guest_leads").update({ enquiry_count: enquiries ?? 0 }).eq("id", e.lead_id);
  }
  await audit(admin, "delete", "enquiries", enquiryId, { status: e.status });
  revalidatePath("/admin");
  revalidatePath("/admin/enquiries");
  return { ok: true };
}

/** Book straight from an enquiry when the price is agreed on the call (no quotation needed). */
export async function convertEnquiryAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({ id, customerTotal: z.coerce.number().min(0).max(10_000_000).nullable(), confirm: z.boolean() }).strict().safeParse(raw);
  if (!p.success) return invalid(p.error);
  const db = serviceClient();
  const { data: e } = await db.from("enquiries").select("*, lead:guest_leads(full_name, phone, email, company, billing_address, gstin, state, state_code)").eq("id", p.data.id).maybeSingle();
  if (!e) return fail("Enquiry not found.");
  if (e.status === "converted") return fail("This enquiry is already booked.");
  if (!e.model_id) return fail("Choose the vehicle on the enquiry and save it first.");
  const { tripFromJourney } = await import("../shared");
  const trip = { ...tripFromJourney(e.journey, e.pickup_address), passengers: e.passenger_count ?? null, extra: e.journey?.extra ?? {} };
  if (!trip.startAt) return fail("Add the trip date and time on the enquiry and save it first.");
  const lead = e.lead as Record<string, string | null>;
  try {
    const b = await createStaffBooking({
      customer: { name: lead.full_name ?? "", phone: lead.phone ?? "", email: lead.email ?? "", company: lead.company ?? "", address: lead.billing_address ?? "", gstin: lead.gstin ?? "", state: lead.state ?? "", stateCode: lead.state_code ?? "" },
      serviceType: (e.service_type ?? e.trip_type) as ServiceType, modelId: e.model_id, trip, customerTotal: p.data.customerTotal,
      source: e.source === "website" ? "website" : "phone", notes: e.notes ?? "", isTest: e.is_test, enquiryId: e.id, confirm: p.data.confirm,
    }, admin);
    await audit(admin, "convert", "enquiries", e.id, { booking: b.reference });
    revalidatePath(`/admin/enquiries/${e.id}`);
    return { ok: true, id: b.id };
  } catch (err) {
    console.error(err);
    return fail(dbError(err instanceof Error ? err.message : "", "Could not create the booking."));
  }
}
