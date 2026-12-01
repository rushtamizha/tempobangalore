"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { computeTotals, documentSeries } from "../documents/model";
import { customerSchema, tripFormSchema } from "../schemas";
import { getBillingSettings } from "../server/billing";
import { createStaffBooking, normalisePhone, upsertLead } from "../server/bookings";
import { dbError, fail, invalid, nextNumber, type Result } from "../server/common";
import { SERVICE_TYPES, emptyTrip, type ServiceType, type TripForm } from "../shared";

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
  isTest: z.boolean(),
}).strict();

/** Save a quotation. It gets its number when first saved; prices include GST when the business is registered. */
export async function saveQuotationAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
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
    trip: { ...v.trip, company: v.customer.company, address: v.customer.address, gstin: v.customer.gstin },
    lines: v.lines, discount: v.discount, taxable: t.taxable, gst_rate: rate, tax: t.cgst + t.sgst + t.igst, total: t.total,
    valid_until: v.validUntil, notes: v.notes || null, is_test: v.isTest,
  };
  if (v.id) {
    const { data: cur } = await db.from("quotations").select("status").eq("id", v.id).maybeSingle();
    if (!cur) return fail("Quotation not found.");
    if (cur.status === "accepted") return fail("This quotation is accepted and turned into a booking. Make a new quotation for changes.");
    const { error } = await db.from("quotations").update(fields).eq("id", v.id);
    if (error) return fail("Could not save the quotation.");
    await audit(admin, "update", "quotations", v.id, { total: t.total });
    revalidatePath(`/admin/quotations/${v.id}`);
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

/** Customer said yes: make the booking at the quoted price and link both ways. */
export async function convertQuotationAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({ id, confirm: z.boolean() }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const db = serviceClient();
  const { data: q } = await db.from("quotations").select("*, enquiry:enquiries(source)").eq("id", p.data.id).maybeSingle();
  if (!q) return fail("Quotation not found.");
  if (q.status === "accepted" || q.booking_id) return fail("This quotation is already a booking.");
  if (!q.model_id) return fail("Choose the vehicle on the quotation first.");
  const trip: TripForm = { ...emptyTrip(), ...(q.trip ?? {}) };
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
    return { ok: true, id: b.id };
  } catch (e) {
    console.error(e);
    return fail(dbError(e instanceof Error ? e.message : "", "Could not create the booking."));
  }
}
