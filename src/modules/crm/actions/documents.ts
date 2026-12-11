"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { audit } from "@/modules/admin/audit";
import { getSettings } from "@/modules/content/queries";
import { processOutbox } from "@/modules/email/outbox";
import { documentEmail } from "@/modules/email/templates";
import { SERVICE_LABEL, computeTotals, documentSeries, formatDateIN, inr, supplierSnapshot, type DocData, type InvoicePurpose } from "../documents/model";
import { termsSchema } from "../schemas";
import { getBillingSettings, saveDefaultTerms } from "../server/billing";
import { dbError, fail, invalid, newShareToken, nextNumber, num, refreshBooking, shareUrl, type Result, type ShareKind } from "../server/common";
import { bookingSnapshot, buildDocData, chargeLines, loadDocBooking, taxSetupFor } from "../server/documents";
import { invoiceOptionsFor } from "../server/invoicing";
import { DOC_KIND_LABEL } from "../shared";

const id = z.string().uuid();
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const LIVE = ["confirmed", "assigned", "in_progress", "completed"];

function totalsColumns(d: DocData) {
  const t = computeTotals(d.lines, d.discount, d.tax);
  return { taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, round_off: t.roundOff, total: t.total };
}

/** Start a proforma (advance request) or the tax invoice for a booking, prefilled from the booking. */
const createSchema = z.object({
  bookingId: id,
  kind: z.enum(["proforma", "invoice"]),
  /** Invoices: what this one covers. Advance and part invoices are for chosen payments; final is the balance. */
  purpose: z.enum(["advance", "part", "final"]).optional(),
  paymentIds: z.array(id).max(20).optional(),
}).strict();

/**
 * Start a proforma (advance request) or an invoice. An invoice can cover the advance, a part payment (both for the
 * payments chosen) or the final balance: the agreed price and billed charges, less what earlier invoices covered.
 */
export async function createDocumentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("billing");
  const p = createSchema.safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const { bookingId, kind } = p.data;
  const purpose: InvoicePurpose = p.data.purpose ?? "final";
  const db = serviceClient();
  const b = await loadDocBooking(bookingId);
  if (!b) return fail("Booking not found.");
  if (kind === "proforma" && !["pending_confirmation", "confirmed", "assigned"].includes(b.status)) return fail("A proforma is for collecting the advance before the trip.");
  if (kind === "invoice" && purpose === "final" && !LIVE.includes(b.status) && !(b.status === "cancelled" && num(b.cancellation_charge) > 0)) {
    return fail("Confirm the booking first. A cancelled booking gets an invoice only when there is a cancellation charge.");
  }
  if (kind === "invoice" && purpose !== "final" && ["declined", "cancelled"].includes(b.status)) return fail("This booking is closed. Record a refund or raise the final invoice instead.");
  const { data: existing } = await db.from("documents").select("id, status, data").eq("booking_id", bookingId).eq("kind", kind).neq("status", "cancelled");
  if ((existing ?? []).some((d) => d.status === "draft")) return fail(`There is already a draft ${(DOC_KIND_LABEL[kind] ?? "document").toLowerCase()}. Open it from the list and issue or delete it first.`);
  if (kind === "invoice" && (existing ?? []).some((d) => d.status === "issued" && ((d.data as DocData)?.purpose ?? "final") === "final")) {
    return fail("This booking already has its final invoice. Use a credit or debit note to change it.");
  }
  const settings = await getBillingSettings();
  const data = await buildDocData(b, settings);
  if (kind === "invoice") {
    const options = (await invoiceOptionsFor([bookingId])).get(bookingId);
    if (!options) return fail("Booking not found.");
    const service = SERVICE_LABEL[(b.service_type ?? b.trip_type) as keyof typeof SERVICE_LABEL] ?? "Trip";
    const what = `${service}${b.model?.name ? ` · ${b.model.name}` : ""}`;
    const gross = (n: number) => Math.round((data.tax.registered ? n / (1 + data.tax.rate / 100) : n) * 100) / 100;
    data.purpose = purpose;
    if (purpose === "advance" || purpose === "part") {
      const chosen = options.payments.filter((x) => (p.data.paymentIds ?? []).includes(x.id));
      if (!chosen.length) return fail("Choose the payments this invoice is for.");
      if (chosen.length !== (p.data.paymentIds ?? []).length) return fail("One of those payments is voided or already on an invoice. Reload and choose again.");
      const amount = chosen.reduce((s, x) => s + x.amount, 0);
      data.paymentIds = chosen.map((x) => x.id);
      data.lines = [{
        label: `${purpose === "advance" ? "Advance" : "Part payment"} for ${what}`,
        detail: `Booking ${b.reference} · ${formatDateIN(b.start_at)} · receipt ${chosen.map((x) => x.receipt).filter(Boolean).join(", ")}`,
        amount: gross(amount),
      }];
      data.discount = 0;
    } else if (options.prior.length) {
      // Final after advance or part invoices: the rest of the trip price, plus the billed charges as their own lines.
      const { data: billed } = await db.from("booking_charges").select("kind, description, qty, rate, amount, bill_customer").eq("booking_id", bookingId).eq("bill_customer", true).order("created_at");
      const charges = chargeLines(billed ?? []);
      const tripLine = options.final.tripTaxable == null
        ? { label: what, detail: "Enter the agreed price", amount: 0 }
        : { label: `${what}, balance`, detail: `Agreed price, less ${options.prior.map((x) => x.number).join(", ")}`, amount: options.final.tripTaxable };
      data.lines = [...(tripLine.amount > 0 || options.final.tripTaxable == null ? [tripLine] : []), ...charges];
      data.discount = 0;
      if (!data.lines.length) return fail("Nothing is left to invoice: earlier invoices already cover the price and there are no billed charges.");
    }
  }
  const row = { kind, booking_id: bookingId, status: "draft", doc_date: today(), data, ...totalsColumns(data), created_by: admin.email };
  const { data: doc, error } = await db.from("documents").insert(row).select("id").single();
  if (error || !doc) return fail("Could not start the document.");
  await audit(admin, "create", "documents", doc.id, { kind, purpose: kind === "invoice" ? purpose : undefined, bookingId });
  refreshBooking(bookingId);
  revalidatePath("/admin/invoices");
  return { ok: true, id: doc.id };
}

/** Credit note (reduce what was billed) or debit note (bill more), always against an issued invoice. */
export async function createNoteAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("billing");
  const p = z.object({
    parentId: id,
    kind: z.enum(["credit_note", "debit_note"]),
    label: z.string().trim().min(3, "Say what this note is for").max(200),
    amount: z.coerce.number().positive("More than 0").max(10_000_000),
  }).strict().safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: parent } = await db.from("documents").select("id, kind, number, status, doc_date, data, booking_id, taxable").eq("id", v.parentId).maybeSingle();
  if (!parent || parent.kind !== "invoice" || parent.status !== "issued") return fail("Notes can only be raised against an issued invoice.");
  if (v.kind === "credit_note") {
    const { data: credits } = await db.from("documents").select("taxable").eq("parent_id", parent.id).eq("kind", "credit_note").neq("status", "cancelled");
    const left = num(parent.taxable) - (credits ?? []).reduce((s, c) => s + num(c.taxable), 0);
    if (v.amount > left + 0.001) return fail(`Credit notes can't exceed the invoice. At most ${inr(left)} (before GST) is left.`, { amount: "Too much" });
  }
  const pd = parent.data as DocData;
  const data: DocData = { ...pd, lines: [{ label: v.label, amount: v.amount }], discount: 0, notes: [], against: { number: parent.number, date: parent.doc_date } };
  const row = { kind: v.kind, booking_id: parent.booking_id, parent_id: parent.id, status: "draft", doc_date: today(), data, ...totalsColumns(data), created_by: admin.email };
  const { data: doc, error } = await db.from("documents").insert(row).select("id").single();
  if (error || !doc) return fail("Could not start the note.");
  await audit(admin, "create", "documents", doc.id, { kind: v.kind, parent: parent.number, amount: v.amount });
  refreshBooking(parent.booking_id);
  return { ok: true, id: doc.id };
}

const lineSchema = z.object({
  label: z.string().trim().min(1, "Add a description").max(200),
  detail: z.string().trim().max(200).optional().default(""),
  qty: z.coerce.number().min(0).max(100_000).nullable().optional(),
  rate: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  amount: z.coerce.number().min(0).max(10_000_000),
}).strict();

const draftSchema = z.object({
  id,
  docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  lines: z.array(lineSchema).min(1, "Add at least one line").max(30),
  discount: z.coerce.number().min(0).max(10_000_000),
  notes: z.array(z.string().trim().max(400)).max(8),
  /** Invoices and proformas: the terms printed on this one, starting from the default invoice terms. */
  terms: termsSchema.optional(),
  /** The owner can make these terms the default for new invoices from the same screen. */
  saveTermsAsDefault: z.boolean().optional(),
}).strict();

/** Invoices and proformas print the invoice terms; credit and debit notes keep their invoice's. */
const TERMED = ["invoice", "proforma"];

export async function saveDraftAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("billing");
  const p = draftSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: doc } = await db.from("documents").select("kind, status, data, booking_id").eq("id", v.id).maybeSingle();
  if (!doc) return fail("Document not found.");
  if (doc.status !== "draft") return fail("Issued documents can't be changed. Use a credit or debit note.");
  const terms = TERMED.includes(doc.kind) ? v.terms : undefined;
  const subtotal = v.lines.reduce((s, l) => s + l.amount, 0);
  if (v.discount > subtotal) return fail("The discount is more than the lines add up to.", { discount: "Too much" });
  const data: DocData = {
    ...(doc.data as DocData),
    lines: v.lines.map((l) => ({ label: l.label, detail: l.detail || undefined, qty: l.qty ?? null, rate: l.rate ?? null, amount: l.amount })),
    discount: v.discount,
    notes: v.notes.filter(Boolean),
    ...(terms ? { terms, termsEdited: true } : {}),
  };
  const { error } = await db.from("documents").update({ doc_date: v.docDate, data, ...totalsColumns(data) }).eq("id", v.id);
  if (error) return fail(dbError(error.message, "Could not save the draft."));
  await audit(admin, "update_draft", "documents", v.id, { lines: v.lines.length, discount: v.discount });
  // "Use these terms for future invoices too": the owner only, because the defaults belong to Billing.
  if (terms && v.saveTermsAsDefault && can(admin.role, "system") && (await saveDefaultTerms("invoiceTerms", terms))) {
    await audit(admin, "update", "settings", "billing", { invoiceTerms: terms });
    revalidatePath("/admin/billing");
  }
  refreshBooking(doc.booking_id);
  return { ok: true };
}

const PREFIX: Record<string, "invoice" | "proforma" | "credit" | "debit"> = { invoice: "invoice", proforma: "proforma", credit_note: "credit", debit_note: "debit" };

/**
 * Issue: freeze the document. The latest business details and booking details are copied in, the next number
 * in the financial-year series is taken, and from then on the database refuses any change except cancelling.
 */
export async function issueDocumentAction(docId: string): Promise<Result> {
  const admin = await requireAdmin("billing");
  if (!id.safeParse(docId).success) return fail("Invalid document.");
  const db = serviceClient();
  const { data: doc } = await db.from("documents").select("id, kind, status, doc_date, data, booking_id, parent_id").eq("id", docId).maybeSingle();
  if (!doc) return fail("Document not found.");
  if (doc.status !== "draft") return fail("This document is already issued.");
  const [settings, b] = await Promise.all([getBillingSettings(), loadDocBooking(doc.booking_id)]);
  if (!b) return fail("Booking not found.");
  const prev = doc.data as DocData;
  const data: DocData = {
    ...prev,
    supplier: supplierSnapshot(settings),
    tax: taxSetupFor(settings, prev.customer),
    booking: doc.parent_id ? prev.booking : await bookingSnapshot(b, false),
    // The terms staff saved on the draft, or else the current default invoice terms.
    terms: TERMED.includes(doc.kind) ? (prev.termsEdited ? prev.terms : settings.invoiceTerms) : prev.terms,
  };
  const totals = totalsColumns(data);
  if (totals.total <= 0) return fail("The total is zero. Add the amounts before issuing.");
  if (doc.kind === "invoice" && (prev.purpose === "advance" || prev.purpose === "part")) {
    const { data: free } = await db.from("payments").select("id").in("id", prev.paymentIds ?? []).is("document_id", null).is("voided_at", null);
    if ((free ?? []).length !== (prev.paymentIds ?? []).length) return fail("A payment on this draft was voided or invoiced elsewhere. Delete this draft and create the invoice again.");
  }
  let number: string;
  try {
    number = await nextNumber(documentSeries(settings.prefixes[PREFIX[doc.kind] ?? "invoice"], doc.doc_date, Boolean(b.is_test)));
  } catch {
    return fail("Could not number the document. Try again.");
  }
  const { error } = await db.from("documents").update({
    status: "issued", number, data, ...totals, issued_at: new Date().toISOString(), issued_by: admin.email, share_token: newShareToken("i"),
  }).eq("id", docId).eq("status", "draft");
  if (error) return fail(dbError(error.message, "Could not issue the document."));
  if (doc.kind === "invoice") {
    // Mark which payments this invoice covers: the chosen ones, or for a final invoice every payment not on an earlier one.
    const link = db.from("payments").update({ document_id: docId }).eq("booking_id", doc.booking_id).is("document_id", null).is("voided_at", null).neq("kind", "refund");
    await (prev.purpose === "advance" || prev.purpose === "part" ? link.in("id", prev.paymentIds ?? []) : link);
  }
  await audit(admin, "issue", "documents", docId, { number, total: totals.total, purpose: prev.purpose });
  refreshBooking(doc.booking_id);
  revalidatePath("/admin/invoices");
  return { ok: true };
}

/** A proforma can be cancelled. An invoice stays; it is corrected with a credit note. */
export async function cancelDocumentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("billing");
  const p = z.object({ id, reason: z.string().trim().min(3, "Say why").max(300) }).strict().safeParse(raw);
  if (!p.success) return invalid(p.error);
  const db = serviceClient();
  const { data: doc } = await db.from("documents").select("kind, status, booking_id").eq("id", p.data.id).maybeSingle();
  if (!doc) return fail("Document not found.");
  if (doc.status !== "issued") return fail("Only issued documents can be cancelled. Delete a draft instead.");
  if (doc.kind === "invoice") return fail("An issued invoice can't be cancelled. Raise a credit note for the full amount instead.");
  const { error } = await db.from("documents").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: admin.email, cancel_reason: p.data.reason }).eq("id", p.data.id);
  if (error) return fail(dbError(error.message, "Could not cancel the document."));
  await audit(admin, "cancel", "documents", p.data.id, { reason: p.data.reason });
  refreshBooking(doc.booking_id);
  return { ok: true };
}

export async function deleteDraftAction(docId: string): Promise<Result> {
  const admin = await requireAdmin("billing");
  if (!id.safeParse(docId).success) return fail("Invalid document.");
  const db = serviceClient();
  const { data: doc } = await db.from("documents").select("status, booking_id").eq("id", docId).maybeSingle();
  if (!doc) return fail("Document not found.");
  if (doc.status !== "draft") return fail("This document is issued. The owner can delete it from its own page.");
  const { error } = await db.from("documents").delete().eq("id", docId);
  if (error) return fail(dbError(error.message, "Could not delete the draft."));
  await audit(admin, "delete_draft", "documents", docId, null);
  refreshBooking(doc.booking_id);
  return { ok: true };
}

/**
 * Delete an issued invoice, proforma, credit note or debit note (owner only, to free space). Its credit and debit
 * notes go with it. Payments shown on it stay on the booking, no longer tied to an invoice.
 */
export async function deleteDocumentAction(docId: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!id.safeParse(docId).success) return fail("Invalid document.");
  const db = serviceClient();
  const { data: doc } = await db.from("documents").select("kind, number, status, total, booking_id").eq("id", docId).maybeSingle();
  if (!doc) return fail("This document is already deleted.");
  for (const step of [
    () => db.from("documents").delete().eq("parent_id", docId),
    () => db.from("documents").delete().eq("id", docId),
  ]) {
    const { error } = await step();
    if (error) {
      console.error("delete document", docId, error.message);
      return fail(dbError(error.message, "Could not delete the document. Try again."));
    }
  }
  await audit(admin, "delete", "documents", docId, { kind: doc.kind, number: doc.number, status: doc.status, total: doc.total });
  refreshBooking(doc.booking_id);
  revalidatePath("/admin/invoices");
  return { ok: true };
}

type ShareTarget = { type: "document" | "receipt" | "voucher" | "quotation"; id: string };
const shareSchema = z.object({ type: z.enum(["document", "receipt", "voucher", "quotation"]), id }).strict();

/** Find (or create) the customer link for a document, plus what the email and WhatsApp message say about it. */
async function shareInfo(t: ShareTarget) {
  const db = serviceClient();
  const table = { document: "documents", receipt: "payments", voucher: "bookings", quotation: "quotations" }[t.type];
  const column = t.type === "voucher" ? "voucher_token" : "share_token";
  const kind: ShareKind = { document: "i", receipt: "r", voucher: "v", quotation: "q" }[t.type] as ShareKind;
  const select = {
    document: "share_token, status, kind, number, total, booking:bookings(id, reference, guest_name, guest_phone, contact_email)",
    receipt: "share_token, voided_at, receipt_number, amount, kind, booking:bookings(id, reference, guest_name, guest_phone, contact_email)",
    voucher: "voucher_token, id, reference, guest_name, guest_phone, contact_email, status",
    quotation: "share_token, status, number, total, customer_name, customer_phone, customer_email, booking_id",
  }[t.type];
  const { data: row } = await db.from(table).select(select).eq("id", t.id).maybeSingle();
  if (!row) return null;
  const r = row as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (t.type === "document" && r.status !== "issued") return { error: "Issue the document before sending it." } as const;
  if (t.type === "receipt" && r.voided_at) return { error: "This payment is voided." } as const;
  if (t.type === "voucher" && !["confirmed", "assigned", "in_progress", "completed"].includes(r.status)) return { error: "Confirm the booking before sending the voucher." } as const;
  let token = r[column] as string | null;
  if (!token) {
    token = newShareToken(kind);
    await db.from(table).update({ [column]: token }).eq("id", t.id);
  }
  const b = t.type === "voucher" ? r : t.type === "quotation" ? { reference: "", guest_name: r.customer_name, guest_phone: r.customer_phone, contact_email: r.customer_email, id: r.booking_id } : r.booking;
  const title: string = t.type === "document" ? DOC_KIND_LABEL[r.kind] ?? "Document" : t.type === "receipt" ? (r.kind === "refund" ? "Refund voucher" : "Payment receipt") : t.type === "voucher" ? "Booking voucher" : "Quotation";
  const number = t.type === "document" ? r.number : t.type === "receipt" ? r.receipt_number : t.type === "voucher" ? r.reference : r.number;
  const amount = t.type === "document" || t.type === "quotation" ? num(r.total) : t.type === "receipt" ? num(r.amount) : null;
  return { token, url: shareUrl(token), title, number: number as string, amount, bookingId: (b?.id ?? null) as string | null, reference: (b?.reference ?? "") as string, name: (b?.guest_name ?? "") as string, phone: (b?.guest_phone ?? "") as string, email: (b?.contact_email ?? "") as string };
}

export async function shareLinkAction(raw: unknown): Promise<Result<{ url: string; message: string; phone: string }>> {
  const admin = await requireAdmin("crm");
  const p = shareSchema.safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const s = await shareInfo(p.data);
  if (!s) return fail("Not found.");
  if ("error" in s) return fail(s.error as string);
  const { site } = await getSettings();
  const message = `Hi ${s.name}, here is your ${s.title.toLowerCase()} ${s.number}${s.amount != null ? ` for ${inr(s.amount)}` : ""} from ${site.name}: ${s.url}`;
  await audit(admin, "share_link", p.data.type, p.data.id, null);
  // Sharing on WhatsApp or copying the link sends a quotation, the same as emailing it.
  if (p.data.type === "quotation") {
    const { data: sent } = await serviceClient().from("quotations").update({ status: "sent" }).eq("id", p.data.id).eq("status", "draft").select("id");
    if (sent?.length) { revalidatePath(`/admin/quotations/${p.data.id}`); revalidatePath("/admin/quotations"); refreshBooking(s.bookingId); }
  }
  return { ok: true, data: { url: s.url, message, phone: s.phone } };
}

export async function emailDocumentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = shareSchema.extend({ to: z.string().trim().max(120).optional() }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const s = await shareInfo(p.data);
  if (!s) return fail("Not found.");
  if ("error" in s) return fail(s.error as string);
  const to = p.data.to || s.email;
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return fail("There is no email address for this customer. Add one or share on WhatsApp.");
  const { site } = await getSettings();
  const mail = documentEmail({
    siteName: site.name, title: `${s.title} ${s.number}`, name: s.name || "there",
    intro: `Please find your ${s.title.toLowerCase()} below. The button opens the PDF, which you can download or print.`,
    rows: ([[`${s.title} number`, s.number], ["Booking", s.reference], ["Amount", s.amount != null ? inr(s.amount) : ""], ["Date", formatDateIN(new Date().toISOString())]] as [string, string][]).filter(([, v]) => v),
    linkLabel: `Open ${s.title.toLowerCase()}`, url: s.url, supportPhone: site.phone,
  });
  const { error } = await serviceClient().from("email_outbox").insert({
    dedupe_key: `doc:${p.data.type}:${p.data.id}:${Date.now()}`, template: `crm_${p.data.type}`, to_email: to,
    subject: mail.subject, html: mail.html, booking_id: s.bookingId,
  });
  if (error) return fail("Could not queue the email.");
  if (p.data.type === "quotation") await serviceClient().from("quotations").update({ status: "sent" }).eq("id", p.data.id).eq("status", "draft");
  await audit(admin, "email", p.data.type, p.data.id, { to });
  after(() => processOutbox(5).catch((e) => console.error(e)));
  refreshBooking(s.bookingId);
  return { ok: true };
}
