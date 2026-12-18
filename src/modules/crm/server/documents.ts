import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { getAirports } from "@/modules/content/queries";
import {
  SERVICE_LABEL, financialDocView, formatDateIN, onStatement, quotationView, receiptView, statementAmount, statementView,
  supplierSnapshot, tripPairs, vehiclePairs, voucherView, type BillingSettings, type BookingSnapshot, type CustomerSnapshot,
  type DocData, type PaymentRow, type ServiceType, type TaxSetup,
} from "../documents/model";
import type { DocLine, DocView } from "../pdf/types";
import { CHARGE_KIND_LABEL, BOOKING_STATUS_LABEL, todayIST } from "../shared";
import { getBillingSettings } from "./billing";
import { num } from "./common";

/** Everything a printed document needs about one booking. Vendor costs are never selected here. */
const BOOKING_FOR_DOCS = `
  id, reference, status, created_at, start_at, end_at, journey, trip_details, pickup_address, service_type, trip_type,
  guest_name, guest_phone, contact_email, passenger_count, fare_snapshot, fare_total, customer_total, is_test,
  billing_name, billing_company, billing_address, billing_gstin, billing_state, billing_state_code, vehicle_reg,
  driver_name, driver_phone, start_km, end_km, cancellation_charge, voucher_token, enquiry_id,
  model:vehicle_models(name, seats, is_ac, category:vehicle_categories(name)),
  vehicle:vehicles(registration_no),
  lead:guest_leads(company, billing_address, gstin, state, state_code),
  quotation:quotations!bookings_quotation_fk(number)`;

export type DocBooking = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function loadDocBooking(id: string): Promise<DocBooking | null> {
  const { data } = await serviceClient().from("bookings").select(BOOKING_FOR_DOCS).eq("id", id).maybeSingle();
  return data;
}

/** GST state codes, the first two digits of every GSTIN. */
const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana",
  "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland",
  "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand",
  "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
  "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
};

/**
 * The bill-to details. Staff never type a state: it comes from the GSTIN. Without a billing name or address the
 * invoice uses the name the customer gave and the pickup address.
 */
export function customerFromBooking(b: DocBooking): CustomerSnapshot {
  const lead = b.lead ?? {};
  const gstin: string = b.billing_gstin || lead.gstin || "";
  const stateCode: string = gstin ? (b.billing_state_code || lead.state_code || gstin.slice(0, 2)) : "";
  return {
    name: b.billing_name || b.guest_name,
    company: b.billing_company || lead.company || "",
    phone: b.guest_phone ?? "",
    email: b.contact_email ?? "",
    address: b.billing_address || lead.billing_address || b.pickup_address || "",
    gstin,
    stateName: stateCode ? b.billing_state || lead.state || GST_STATES[stateCode] || "" : "",
    stateCode,
  };
}

/**
 * GST for passenger transport. The place of supply is the customer's state when they give a GSTIN, otherwise the
 * state where the trip starts (our state). Same state: CGST + SGST. Different state: IGST. The accountant confirms
 * these rules in Billing details before the business relies on them.
 */
export function taxSetupFor(s: BillingSettings, c: CustomerSnapshot): TaxSetup {
  const customerState = c.gstin && c.stateCode ? { name: c.stateName, code: c.stateCode } : null;
  const place = customerState ?? { name: s.stateName, code: s.stateCode };
  return {
    registered: s.gstRegistered,
    rate: s.gstRegistered ? s.gstRate : 0,
    sac: s.sac,
    intraState: place.code === s.stateCode,
    placeOfSupply: `${place.name}${place.code ? ` (${place.code})` : ""}`,
    reverseCharge: false,
  };
}

async function airportName(code: unknown) {
  if (typeof code !== "string" || !code) return "";
  const airports = await getAirports().catch(() => []);
  return airports.find((a) => a.code === code)?.name ?? code;
}

export async function bookingSnapshot(b: DocBooking, withDriver: boolean): Promise<BookingSnapshot> {
  const fare = b.fare_snapshot?.fare;
  const priced = fare && fare.kind === "priced";
  const trip = tripPairs({
    serviceType: (b.service_type ?? b.trip_type) as ServiceType,
    journey: b.journey ?? {},
    tripDetails: b.trip_details ?? {},
    pickupAddress: b.pickup_address ?? "",
    startAt: b.start_at,
    endAt: b.end_at,
    passengers: b.passenger_count ?? null,
    airportName: await airportName(b.journey?.airportCode),
    startKm: b.start_km,
    endKm: b.end_km,
    fare: priced ? { includedKm: fare.includedKm, distanceKm: fare.distanceKm, airportKm: fare.airportKm ?? null, extraKmRate: fare.extraKmRate, extraHourRate: fare.extraHourRate } : null,
  });
  const vehicle = vehiclePairs({
    category: b.model?.category?.name ?? "",
    model: b.model?.name ?? "",
    seats: b.model?.seats ?? null,
    ac: b.model?.is_ac ?? null,
    registration: b.vehicle?.registration_no || b.vehicle_reg || "",
    driverName: b.driver_name ?? "",
    driverPhone: b.driver_phone ?? "",
  }, withDriver);
  return {
    reference: b.reference,
    bookingDate: String(b.created_at).slice(0, 10),
    serviceType: (b.service_type ?? b.trip_type) as ServiceType,
    enquiryRef: b.enquiry_id ? `ENQ-${String(b.enquiry_id).slice(0, 8).toUpperCase()}` : "",
    quotationRef: b.quotation?.number ?? "",
    customerRef: b.trip_details?.customerRef ?? "",
    trip,
    vehicle,
  };
}

/** Lines for a new invoice: the agreed price (or the website fare) plus every charge billed to the customer. */
export function defaultLines(b: DocBooking, charges: DocBooking[], tax: TaxSetup): { lines: DocLine[]; discount: number } {
  const service = SERVICE_LABEL[(b.service_type ?? b.trip_type) as ServiceType] ?? "Trip";
  const model = b.model?.name ? ` · ${b.model.name}` : "";
  const fromGross = (gross: number) => Math.round((tax.registered ? gross / (1 + tax.rate / 100) : gross) * 100) / 100;
  const lines: DocLine[] = [];
  let discount = 0;
  if (b.status === "cancelled") {
    lines.push({ label: "Cancellation charge", detail: `Booking ${b.reference}`, amount: fromGross(num(b.cancellation_charge)) });
  } else if (b.customer_total != null) {
    lines.push({ label: `${service}${model}`, detail: `${formatDateIN(b.start_at)}${b.end_at && formatDateIN(b.end_at) !== formatDateIN(b.start_at) ? ` to ${formatDateIN(b.end_at)}` : ""}`, amount: fromGross(num(b.customer_total)) });
  } else if (b.fare_snapshot?.fare?.kind === "priced") {
    const f = b.fare_snapshot.fare;
    for (const l of f.lines as { label: string; formula?: string; amount: number }[]) lines.push({ label: l.label, detail: l.formula, amount: l.amount });
    discount = f.discount?.amount ?? 0;
  } else {
    lines.push({ label: `${service}${model}`, detail: "Enter the agreed price", amount: 0 });
  }
  if (b.status !== "cancelled") lines.push(...chargeLines(charges));
  return { lines, discount };
}

/** Invoice lines for the extra charges billed to the customer (amounts before GST). */
export function chargeLines(charges: DocBooking[]): DocLine[] {
  return charges.filter((x) => x.bill_customer).map((c) => {
    const qty = num(c.qty);
    const showQty = qty !== 1 || c.kind === "extra_km" || c.kind === "extra_hour";
    return { label: CHARGE_KIND_LABEL[c.kind] ?? "Charge", detail: c.description || undefined, qty: showQty ? qty : null, rate: showQty ? num(c.rate) : null, amount: num(c.amount) };
  });
}

export async function buildDocData(b: DocBooking, settings: BillingSettings): Promise<DocData> {
  const { data: charges } = await serviceClient().from("booking_charges").select("kind, description, qty, rate, amount, bill_customer").eq("booking_id", b.id).order("created_at");
  const customer = customerFromBooking(b);
  const tax = taxSetupFor(settings, customer);
  const { lines, discount } = defaultLines(b, charges ?? [], tax);
  return {
    supplier: supplierSnapshot(settings),
    customer,
    booking: await bookingSnapshot(b, false),
    lines,
    discount,
    tax,
    notes: [],
    terms: settings.invoiceTerms,
  };
}
async function bookingPayments(bookingId: string, keep: (p: { id: string; document_id: string | null }) => boolean = () => true): Promise<PaymentRow[]> {
  const { data } = await serviceClient().from("payments")
    .select("id, document_id, paid_on, mode, reference, receipt_number, amount, kind").eq("booking_id", bookingId).is("voided_at", null).order("paid_on").order("created_at");
  return (data ?? []).filter(keep).map((p) => ({ date: formatDateIN(p.paid_on), mode: p.mode, reference: p.reference ?? "", receipt: p.receipt_number ?? "", amount: num(p.amount), kind: p.kind }));
}

/**
 * Payments printed on an invoice: an advance or part invoice shows the payments it was made for; a final invoice
 * shows the payments no earlier invoice covers. A proforma shows everything received so far.
 */
function paymentsFor(doc: { id: string; kind: string; data: DocData }) {
  if (doc.kind === "invoice" && (doc.data.purpose === "advance" || doc.data.purpose === "part")) {
    const ids = new Set(doc.data.paymentIds ?? []);
    return (p: { id: string }) => ids.has(p.id);
  }
  if (doc.kind === "invoice") return (p: { document_id: string | null }) => p.document_id == null || p.document_id === doc.id;
  return () => true;
}

export const LOGO_PATH = () => import("../pdf/render").then((m) => m.PDF_LOGO_PATH);

/** Printed view of a stored proforma, invoice or note. */
export async function documentView(id: string): Promise<{ view: DocView; filename: string } | null> {
  const db = serviceClient();
  const { data: d } = await db.from("documents").select("id, kind, number, status, doc_date, data, booking_id, booking:bookings(is_test)").eq("id", id).maybeSingle();
  if (!d) return null;
  const [payments, { data: notes }] = await Promise.all([
    d.kind === "invoice" || d.kind === "proforma" ? bookingPayments(d.booking_id, paymentsFor({ id: d.id, kind: d.kind, data: d.data as DocData })) : Promise.resolve([]),
    db.from("documents").select("total").eq("parent_id", id).eq("kind", "credit_note").eq("status", "issued"),
  ]);
  const credits = (notes ?? []).reduce((s, n) => s + num(n.total), 0);
  const view = financialDocView({
    kind: d.kind, number: d.number, date: d.doc_date, status: d.status, data: d.data as DocData, payments, credits,
    test: Boolean((d.booking as { is_test?: boolean } | null)?.is_test), logoPath: await LOGO_PATH(),
  });
  return { view, filename: `${(d.number ?? `draft-${d.kind}`).replace(/\//g, "-")}.pdf` };
}

export async function receiptViewFor(paymentId: string): Promise<{ view: DocView; filename: string } | null> {
  const db = serviceClient();
  const { data: p } = await db.from("payments").select("id, booking_id, kind, amount, paid_on, mode, reference, notes, receipt_number, voided_at").eq("id", paymentId).maybeSingle();
  if (!p || !p.receipt_number) return null;
  const [b, settings, { data: doc }] = await Promise.all([
    loadDocBooking(p.booking_id),
    getBillingSettings(),
    db.from("documents").select("number").eq("booking_id", p.booking_id).eq("status", "issued").in("kind", ["invoice", "proforma"]).order("issued_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!b) return null;
  const view = receiptView({
    receiptNumber: p.receipt_number,
    payment: { date: formatDateIN(p.paid_on), mode: p.mode, reference: p.reference ?? "", receipt: p.receipt_number, amount: num(p.amount), kind: p.kind, notes: p.notes ?? "" },
    customer: customerFromBooking(b),
    booking: { reference: b.reference, serviceType: (b.service_type ?? b.trip_type) as ServiceType, documentNumber: doc?.number ?? "" },
    settings, voided: Boolean(p.voided_at), test: Boolean(b.is_test), logoPath: await LOGO_PATH(),
  });
  return { view, filename: `${p.receipt_number.replace(/\//g, "-")}.pdf` };
}

export async function voucherViewFor(bookingId: string): Promise<{ view: DocView; filename: string } | null> {
  const [b, settings, payments] = await Promise.all([loadDocBooking(bookingId), getBillingSettings(), bookingPayments(bookingId)]);
  if (!b) return null;
  const { data: fin } = await serviceClient().from("booking_finance").select("expected_total, received, refunded").eq("booking_id", bookingId).maybeSingle();
  const snapshot = await bookingSnapshot(b, true);
  const view = voucherView({
    booking: { ...snapshot, status: BOOKING_STATUS_LABEL[b.status] ?? b.status },
    customer: customerFromBooking(b),
    pickupInstructions: b.trip_details?.pickupInstructions ? [String(b.trip_details.pickupInstructions)] : [],
    amountDue: fin ? { total: num(fin.expected_total), received: num(fin.received) - num(fin.refunded) } : null,
    payments,
    settings, test: Boolean(b.is_test), logoPath: await LOGO_PATH(),
  });
  return { view, filename: `voucher-${b.reference}.pdf` };
}

export async function quotationViewFor(id: string): Promise<{ view: DocView; filename: string } | null> {
  const db = serviceClient();
  const { data: q } = await db.from("quotations").select("*, model:vehicle_models(name, seats, is_ac, category:vehicle_categories(name))").eq("id", id).maybeSingle();
  if (!q) return null;
  const settings = await getBillingSettings();
  const { quotationTrip } = await import("./quotation-trip");
  const t = await quotationTrip(q);
  const view = quotationView({
    number: q.number, date: String(q.created_at).slice(0, 10), validUntil: q.valid_until,
    customer: { name: q.customer_name, company: q.trip?.company ?? "", phone: q.customer_phone ?? "", email: q.customer_email ?? "", address: q.trip?.address ?? "", gstin: q.trip?.gstin ?? "", stateName: "", stateCode: "" },
    serviceType: q.service_type, trip: t.trip, vehicle: t.vehicle, lines: q.lines ?? [], discount: num(q.discount), gstRate: num(q.gst_rate),
    enquiryRef: q.enquiry_id ? `ENQ-${String(q.enquiry_id).slice(0, 8).toUpperCase()}` : "",
    notes: q.notes ? String(q.notes).split("\n").filter(Boolean) : [], settings, test: Boolean(q.is_test), logoPath: await LOGO_PATH(),
    // Its own terms, written when it was made; older quotations print the current default terms.
    terms: Array.isArray(q.trip?.terms) ? (q.trip.terms as unknown[]).map(String) : undefined,
  });
  return { view, filename: `${(q.number ?? "quotation").replace(/\//g, "-")}.pdf` };
}

/**
 * One customer's statement: every booking that charges something or had money move on it, oldest trip first, and every
 * payment against those bookings. Test bookings stay off a real customer's statement; a customer who has only test
 * bookings gets those, marked TEST. Vendor costs are never selected.
 */
export async function statementViewFor(customerId: string): Promise<{ view: DocView; filename: string } | null> {
  const db = serviceClient();
  const [{ data: c }, { data: rows }, settings] = await Promise.all([
    db.from("guest_leads").select("full_name, phone, email, company, gstin, state, state_code, billing_address").eq("id", customerId).maybeSingle(),
    db.from("bookings")
      .select("id, reference, status, service_type, trip_type, journey, pickup_address, start_at, end_at, cancellation_charge, is_test, model:vehicle_models(name)")
      .eq("lead_id", customerId).order("start_at").order("created_at"),
    getBillingSettings(),
  ]);
  if (!c || !rows?.length) return null;
  const bookings = rows as DocBooking[];
  const ids = bookings.map((b) => b.id as string);
  const [{ data: fin }, { data: pays }] = await Promise.all([
    db.from("booking_finance").select("booking_id, expected_total").in("booking_id", ids),
    db.from("payments").select("booking_id, paid_on, mode, reference, receipt_number, amount, kind")
      .in("booking_id", ids).is("voided_at", null).order("paid_on").order("created_at"),
  ]);
  const expected = new Map((fin ?? []).map((f) => [f.booking_id as string, num(f.expected_total)]));
  const paymentCount = new Map<string, number>();
  for (const p of pays ?? []) paymentCount.set(p.booking_id, (paymentCount.get(p.booking_id) ?? 0) + 1);
  const listed = bookings
    .map((b) => ({ b, amount: statementAmount(b.status, expected.get(b.id) ?? 0, num(b.cancellation_charge)) }))
    .filter(({ b, amount }) => onStatement(amount, paymentCount.get(b.id) ?? 0));
  const real = listed.filter(({ b }) => !b.is_test);
  const shown = real.length ? real : listed;
  if (!shown.length) return null;
  const referenceOf = new Map(shown.map(({ b }) => [b.id as string, b.reference as string]));
  const date = todayIST();
  const gstin: string = c.gstin ?? "";
  const stateCode: string = gstin ? c.state_code || gstin.slice(0, 2) : "";
  const view = statementView({
    date,
    customer: {
      name: c.full_name, company: c.company ?? "", phone: c.phone ?? "", email: c.email ?? "", address: c.billing_address ?? "",
      gstin, stateName: stateCode ? c.state || GST_STATES[stateCode] || "" : "", stateCode,
    },
    bookings: shown.map(({ b, amount }) => ({
      reference: b.reference, serviceType: (b.service_type ?? b.trip_type) as ServiceType, status: b.status, startAt: b.start_at, endAt: b.end_at,
      journey: b.journey ?? {}, pickupAddress: b.pickup_address ?? "", vehicle: b.model?.name ?? "", amount,
    })),
    payments: (pays ?? []).filter((p) => referenceOf.has(p.booking_id)).map((p) => ({
      date: formatDateIN(p.paid_on), mode: p.mode, reference: p.reference ?? "", receipt: p.receipt_number ?? "", amount: num(p.amount),
      kind: p.kind, booking: referenceOf.get(p.booking_id) ?? "",
    })),
    settings, test: real.length === 0, logoPath: await LOGO_PATH(),
  });
  const slug = String(c.full_name ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return { view, filename: `statement-${slug || "customer"}-${date}.pdf` };
}

export async function renderView(v: DocView) {
  const { renderPdf } = await import("../pdf/render");
  return renderPdf(v);
}
