/*
 * Document model shared by invoices, notes, quotations, receipts and vouchers. Pure functions only (no database),
 * so the same code builds the PDF, the on-screen preview and the totals saved with each document.
 */
import { rupeesInWords } from "../pdf/words";
import type { DocLine, DocType, DocView, Pair } from "../pdf/types";

export type ServiceType = "airport" | "local" | "round_trip" | "one_way" | "package" | "custom";
export const SERVICE_LABEL: Record<ServiceType, string> = {
  airport: "Airport transfer", local: "Local rental", round_trip: "Outstation round trip", one_way: "Outstation one way",
  package: "Fixed package", custom: "Custom booking",
};

/** Business details from Settings → Billing. Copied into each document when it's issued. */
export interface BillingSettings {
  legalName: string;
  brandName: string;
  tagline: string;
  address: string; // multi-line
  stateName: string;
  stateCode: string;
  gstin: string;
  pan: string;
  phone: string;
  email: string;
  website: string;
  gstRegistered: boolean;
  gstRate: number;
  sac: string;
  /** Set once the accountant has confirmed rate, SAC and place of supply; until then documents say "Draft settings". */
  taxConfirmed: boolean;
  prefixes: { invoice: string; proforma: string; credit: string; debit: string; receipt: string; quotation: string };
  bank: { accountName: string; bankName: string; accountNumber: string; ifsc: string; upiId: string };
  signatoryName: string;
  signatoryTitle: string;
  invoiceTerms: string[];
  quotationTerms: string[];
  voucherNotes: string[];
  thanks: string;
  quoteValidDays: number;
}

export interface CustomerSnapshot {
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  stateName: string;
  stateCode: string;
}

export interface BookingSnapshot {
  reference: string;
  bookingDate: string; // ISO date
  serviceType: ServiceType;
  enquiryRef: string;
  quotationRef: string;
  customerRef: string;
  trip: Pair[];
  vehicle: Pair[];
}

export interface TaxSetup {
  registered: boolean;
  rate: number;
  sac: string;
  intraState: boolean;
  placeOfSupply: string; // "Karnataka (29)"
  reverseCharge: boolean;
}

/** What an issued document keeps forever (documents.data). */
export interface DocData {
  supplier: Omit<BillingSettings, "prefixes" | "quotationTerms" | "voucherNotes" | "quoteValidDays">;
  customer: CustomerSnapshot;
  booking: BookingSnapshot;
  lines: DocLine[];
  discount: number;
  tax: TaxSetup;
  notes: string[];
  terms: string[];
  against?: { number: string; date: string };
  /** Invoices only: what this invoice covers. Missing means a final (full) invoice. */
  purpose?: InvoicePurpose;
  /** Advance and part invoices: the payments this invoice is for. */
  paymentIds?: string[];
}

export type InvoicePurpose = "advance" | "part" | "final";
export const PURPOSE_LABEL: Record<InvoicePurpose, string> = { advance: "Advance", part: "Part payment", final: "Final" };

export interface Totals {
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Taxable value, GST split and rounding to whole rupees, as on Indian invoices. */
export function computeTotals(lines: DocLine[], discount: number, tax: Pick<TaxSetup, "registered" | "rate" | "intraState">): Totals {
  const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0));
  const disc = r2(Math.min(Math.max(discount, 0), subtotal));
  const taxable = r2(subtotal - disc);
  const gst = tax.registered ? r2((taxable * tax.rate) / 100) : 0;
  const cgst = tax.registered && tax.intraState ? r2(gst / 2) : 0;
  const sgst = tax.registered && tax.intraState ? r2(gst - cgst) : 0;
  const igst = tax.registered && !tax.intraState ? gst : 0;
  const exact = r2(taxable + cgst + sgst + igst);
  const total = Math.round(exact);
  return { subtotal, discount: disc, taxable, cgst, sgst, igst, roundOff: r2(total - exact), total };
}

export const inr = (n: number) => `₹ ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function formatDateIN(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function formatDateTimeIN(iso: string | null | undefined) {
  if (!iso) return "";
  // Journey times are stored as IST wall-clock "YYYY-MM-DDTHH:mm"; timestamps carry their own zone.
  const d = new Date(/T\d\d:\d\d$/.test(iso) ? `${iso}:00+05:30` : iso);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

/** Indian financial year label for a date: 2026-11-25 → "26-27". */
/** "2026-04-01" → "26-27". Reads the calendar date as written (an IST date), so no time-zone shift can move it. */
export function financialYear(iso: string) {
  const y = Number(iso.slice(0, 4)) % 100;
  const month = Number(iso.slice(5, 7)); // 1–12
  const start = month >= 4 ? y : y - 1;
  const pad = (n: number) => String((n + 100) % 100).padStart(2, "0");
  return `${pad(start)}-${pad(start + 1)}`;
}

/** Series key and printed number: prefix/FY/0001, with TEST- in front for test bookings. GST allows up to 16 characters. */
export function documentSeries(prefix: string, isoDate: string, test: boolean) {
  return `${test ? "TEST-" : ""}${prefix}/${financialYear(isoDate)}`;
}
export const formatDocNumber = (series: string, seq: number) => `${series}/${String(seq).padStart(4, "0")}`;

const filled = (pairs: [string, string | number | null | undefined | false][]): Pair[] =>
  pairs.filter(([, v]) => v !== null && v !== undefined && v !== false && String(v).trim() !== "" && v !== 0).map(([k, v]) => [k, String(v)]);

// ---------------------------------------------------------------------------
// Trip and vehicle details by service type
// ---------------------------------------------------------------------------
export interface TripSource {
  serviceType: ServiceType;
  journey: Record<string, unknown>;
  tripDetails: Record<string, unknown>;
  pickupAddress: string;
  startAt: string;
  endAt: string;
  passengers: number | null;
  airportName?: string;
  startKm?: number | null;
  endKm?: number | null;
  /** From the fare snapshot when the website priced the trip. */
  fare?: { includedKm: number | null; distanceKm: number | null; extraKmRate: number | null; extraHourRate: number | null } | null;
}

const place = (p: unknown) => (p && typeof p === "object" && "label" in p ? String((p as { label: unknown }).label) : "");
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : null);

export function tripDays(startAt: string, endAt: string) {
  const day = (iso: string) => new Date(new Date(iso).toLocaleString("en-US", { timeZone: "Asia/Kolkata" })).setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((day(endAt) - day(startAt)) / 86_400_000) + 1);
}

export function tripPairs(t: TripSource): Pair[] {
  const j = t.journey;
  const d = t.tripDetails;
  const days = tripDays(t.startAt, t.endAt);
  const km = t.startKm != null && t.endKm != null ? t.endKm - t.startKm : null;
  const included = t.fare?.includedKm ?? null;
  const extraKm = km != null && included != null && km > included ? km - included : null;
  const pax = t.passengers;
  switch (t.serviceType) {
    case "airport":
      return filled([
        ["Transfer", j.direction === "drop" ? "Airport drop" : "Airport pickup"],
        ["Airport", [t.airportName || str(j.airportCode), str(j.terminal)].filter(Boolean).join(", ")],
        ["Flight number", str(d.flightNumber)],
        ["Flight time", str(d.flightTime)],
        ["Pickup date and time", formatDateTimeIN(str(j.pickupAt) || t.startAt)],
        ["Pickup address", j.direction === "drop" ? t.pickupAddress || place(j.location) : `${t.airportName || str(j.airportCode)} ${str(j.terminal)}`.trim()],
        ["Drop address", j.direction === "drop" ? `${t.airportName || str(j.airportCode)} ${str(j.terminal)}`.trim() : str(d.dropAddress) || place(j.location)],
        ["Passengers", pax],
        ["Waiting time", str(d.waiting)],
      ]);
    case "local": {
      const [hours, pkgKm] = str(j.packageKey).split("-").map(Number);
      return filled([
        ["Package", str(d.packageName) || (hours ? `${hours} hrs / ${pkgKm} km` : "")],
        ["Reporting time", formatDateTimeIN(str(j.pickupAt) || t.startAt)],
        ["Reporting location", t.pickupAddress || place(j.pickup)],
        ["Hours included", hours ? `${hours} hrs` : ""],
        ["Kilometres included", pkgKm ? `${pkgKm} km` : ""],
        ["Kilometres travelled", km != null ? `${km} km` : ""],
        ["Extra kilometres", num(d.extraKm) ?? (km != null && pkgKm && km > pkgKm ? km - pkgKm : null)],
        ["Extra hours", num(d.extraHours)],
        ["Passengers", pax],
      ]);
    }
    case "round_trip":
      return filled([
        ["Starting location", t.pickupAddress || place(j.pickup)],
        ["Destination and route", str(d.route) || place(j.destination)],
        ["Pickup date and time", formatDateTimeIN(str(j.pickupAt) || t.startAt)],
        ["Return date", formatDateIN(str(j.returnAt) || t.endAt)],
        ["Number of days", `${days} day${days > 1 ? "s" : ""}`],
        ["Minimum km per day", str(d.minKmPerDay) ? `${str(d.minKmPerDay)} km` : ""],
        ["Kilometres included", included ? `${included} km` : ""],
        ["Kilometres travelled", km != null ? `${km} km` : ""],
        ["Extra kilometres", extraKm],
        ["Nights", days > 1 ? days - 1 : null],
        ["Passengers", pax],
      ]);
    case "one_way":
      return filled([
        ["Pickup location", t.pickupAddress || place(j.pickup)],
        ["Drop location", place(j.destination)],
        ["Pickup date and time", formatDateTimeIN(str(j.pickupAt) || t.startAt)],
        ["Trip distance", t.fare?.distanceKm ? `${t.fare.distanceKm} km` : km != null ? `${km} km` : ""],
        ["Passengers", pax],
      ]);
    case "package":
      return filled([
        ["Package", str(d.packageName)],
        ["Destination", str(d.destination) || place(j.destination)],
        ["Travel dates", `${formatDateIN(t.startAt)} to ${formatDateIN(t.endAt)}`],
        ["Days and nights", str(d.daysNights) || `${days} days, ${Math.max(0, days - 1)} nights`],
        ["Pickup", t.pickupAddress || place(j.pickup)],
        ["Passengers", pax],
        ["Inclusions", str(d.inclusions)],
      ]);
    default:
      return filled([
        ["Service", str(d.description)],
        ["Journey", str(d.journey) || [place(j.pickup), place(j.destination)].filter(Boolean).join(" to ")],
        ["Start", formatDateTimeIN(t.startAt)],
        ["End", formatDateTimeIN(t.endAt)],
        ["Pickup", t.pickupAddress],
        ["Passengers", pax],
      ]);
  }
}

export interface VehicleSource {
  category: string;
  model: string;
  seats: number | null;
  ac: boolean | null;
  registration: string;
  driverName: string;
  driverPhone: string;
}

export function vehiclePairs(v: VehicleSource, withDriver: boolean): Pair[] {
  const name = v.model || v.category;
  return filled([
    ["Vehicle", [name, v.seats && !name?.includes(String(v.seats)) ? `${v.seats} seats` : "", v.ac == null ? "" : v.ac ? "AC" : "Non-AC"].filter(Boolean).join(" · ")],
    ["Registration number", v.registration],
    ["Driver", withDriver ? [v.driverName, v.driverPhone].filter(Boolean).join(" · ") : ""],
  ]);
}

// ---------------------------------------------------------------------------
// From stored data to the printed view
// ---------------------------------------------------------------------------
export interface PaymentRow { date: string; mode: string; reference: string; receipt: string; amount: number; kind: string }

const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", bank_transfer: "Bank transfer", card: "Card", cheque: "Cheque", other: "Other" };
export const modeLabel = (m: string) => MODE_LABEL[m] ?? m;

function supplierParty(sup: DocData["supplier"]) {
  return {
    heading: "From",
    name: sup.legalName,
    // The brand name sits in the header and the website in the footer, so the box keeps only what the law asks for.
    lines: [...sup.address.split("\n"), [sup.phone, sup.email].filter(Boolean).join(" · ")].filter(Boolean),
    pairs: filled([
      ["GSTIN", sup.gstRegistered ? sup.gstin : ""],
      ["PAN", sup.gstRegistered ? "" : sup.pan], // a GSTIN already contains the PAN
      ["State", sup.stateName ? `${sup.stateName}${sup.stateCode ? ` (${sup.stateCode})` : ""}` : ""],
    ]),
  };
}

function customerParty(c: CustomerSnapshot, tax: TaxSetup | null, heading = "Bill to") {
  return {
    heading,
    name: c.company || c.name,
    lines: [c.company ? `Attn: ${c.name}` : "", ...c.address.split("\n"), [c.phone, c.email].filter(Boolean).join(" · ")].filter(Boolean),
    pairs: filled([
      ["GSTIN", c.gstin],
      ["State", c.stateName ? `${c.stateName}${c.stateCode ? ` (${c.stateCode})` : ""}` : ""],
      ["Place of supply", tax?.registered ? tax.placeOfSupply : ""],
    ]),
  };
}

function totalsRows(t: Totals, tax: TaxSetup): Pair[] {
  const half = tax.rate / 2;
  return filled([
    // Shown when something sits between the rows and the total: a discount, or rounding without GST rows above it.
    ["Subtotal", t.discount || (!tax.registered && t.roundOff) ? inr(t.subtotal) : ""],
    ["Discount", t.discount ? `− ${inr(t.discount)}` : ""],
    ["Taxable value", tax.registered ? inr(t.taxable) : ""],
    [`CGST ${half}%`, t.cgst ? inr(t.cgst) : ""],
    [`SGST ${half}%`, t.sgst ? inr(t.sgst) : ""],
    [`IGST ${tax.rate}%`, t.igst ? inr(t.igst) : ""],
    ["Round off", t.roundOff ? `${t.roundOff > 0 ? "+" : "−"} ${inr(Math.abs(t.roundOff))}` : ""],
  ]);
}

export function paymentStatus(total: number, received: number): "Paid" | "Partially paid" | "Unpaid" {
  if (received >= total - 0.5 && total > 0) return "Paid";
  return received > 0 ? "Partially paid" : "Unpaid";
}

function paymentBlock(total: number, rows: PaymentRow[], credits: number, sup: DocData["supplier"], showInstructions: boolean, totalLabel = "Total invoice amount"): DocView["payment"] {
  const ins = rows.filter((r) => r.kind !== "refund");
  const advance = ins.filter((r) => r.kind === "advance").reduce((s, r) => s + r.amount, 0);
  const later = ins.filter((r) => r.kind !== "advance").reduce((s, r) => s + r.amount, 0);
  const refunds = rows.filter((r) => r.kind === "refund").reduce((s, r) => s + r.amount, 0);
  const received = advance + later - refunds;
  const due = Math.max(0, r2(total - credits - received));
  const instructions = showInstructions && due > 0 ? filled([
    ["A/c name", sup.bank.accountName],
    ["Bank", sup.bank.bankName],
    ["A/c no.", sup.bank.accountNumber],
    ["IFSC", sup.bank.ifsc],
    ["UPI", sup.bank.upiId],
  ]) : [];
  return {
    summary: filled([
      [totalLabel, inr(total)],
      ["Advance received", advance ? inr(advance) : ""],
      ["Subsequent payments", later ? inr(later) : ""],
      ["Credit notes and adjustments", credits ? `− ${inr(credits)}` : ""],
      ["Refunds", refunds ? `− ${inr(refunds)}` : ""],
      ["Total amount received", inr(received)],
    ]).concat([["Outstanding balance", inr(due)]]),
    // Nothing owed (a ₹0 or fully credited document): no status, or Paid if money came in anyway.
    status: refunds && received <= 0 ? "Refunded" : total - credits <= 0 ? (received > 0 ? "Paid" : null) : paymentStatus(total - credits, received),
    rows: rows.map((r) => ({ ...r, mode: modeLabel(r.mode), amount: r.kind === "refund" ? -r.amount : r.amount })),
    instructions,
  };
}

/** Rows to print: ₹0 rows are left out, unless every row is ₹0 (a cancelled or free trip still lists what it was for). */
function printedLines(lines: DocLine[]) {
  const charged = lines.filter((l) => l.amount !== 0);
  return charged.length ? charged : lines;
}
const hasQty = (lines: DocLine[]) => lines.some((l) => l.qty != null && l.rate != null);

const KIND_TITLE: Record<"invoice" | "proforma" | "credit_note" | "debit_note", (registered: boolean) => string> = {
  invoice: (g) => (g ? "TAX INVOICE" : "INVOICE"),
  proforma: () => "PROFORMA INVOICE",
  credit_note: () => "CREDIT NOTE",
  debit_note: () => "DEBIT NOTE",
};

export interface FinancialDocInput {
  kind: "invoice" | "proforma" | "credit_note" | "debit_note";
  number: string | null;
  date: string;
  status: "draft" | "issued" | "cancelled";
  data: DocData;
  payments: PaymentRow[];
  credits: number;
  test: boolean;
  logoPath: string | null;
}

/** Proforma, tax invoice, credit note or debit note → printed view. */
export function financialDocView(i: FinancialDocInput): DocView {
  const { data } = i;
  const t = computeTotals(data.lines, data.discount, data.tax);
  const numberLabel = i.number ?? "Draft";
  const labelNo = i.kind === "invoice" ? "Invoice No." : i.kind === "proforma" ? "Proforma No." : "Note No.";
  return {
    type: i.kind,
    title: KIND_TITLE[i.kind](data.tax.registered),
    subtitle: i.kind === "proforma" ? "Advance payment request. Not a tax invoice."
      : data.against ? `Against invoice ${data.against.number} dated ${formatDateIN(data.against.date)}`
      : i.kind === "invoice" && data.purpose === "advance" ? `Advance received for booking ${data.booking.reference}`
      : i.kind === "invoice" && data.purpose === "part" ? `Part payment for booking ${data.booking.reference}`
      : undefined,
    number: numberLabel,
    meta: filled([
      [labelNo, numberLabel],
      [i.kind === "invoice" ? "Invoice date" : "Date", formatDateIN(i.date)],
      ["Booking ID", data.booking.reference],
    ]),
    brand: { name: data.supplier.brandName, tagline: data.supplier.tagline, logoPath: i.logoPath },
    supplier: supplierParty(data.supplier),
    customer: customerParty(data.customer, data.tax),
    // The booking ID is already in the header, so the strip starts with the booking date.
    reference: filled([
      ["Booking date", formatDateIN(data.booking.bookingDate)],
      ["Enquiry", data.booking.enquiryRef],
      ["Quotation", data.booking.quotationRef],
      ["Customer reference", data.booking.customerRef],
    ]),
    trip: { heading: `Trip details · ${SERVICE_LABEL[data.booking.serviceType]}`, pairs: data.booking.trip },
    vehicle: data.booking.vehicle,
    lines: printedLines(data.lines),
    showQty: hasQty(printedLines(data.lines)),
    totals: {
      rows: totalsRows(t, data.tax),
      totalLabel: i.kind === "credit_note" ? "Credit amount" : i.kind === "proforma" ? "Total amount" : "Invoice total",
      total: t.total,
      words: rupeesInWords(t.total),
    },
    payment: i.kind === "invoice" || i.kind === "proforma" ? paymentBlock(t.total, i.payments, i.kind === "invoice" ? i.credits : 0, data.supplier, true) : null,
    terms: data.terms,
    declarations: [
      data.tax.registered ? `SAC ${data.tax.sac}. Tax payable on reverse charge: ${data.tax.reverseCharge ? "Yes" : "No"}.` : "The supplier is not registered under GST. No GST is charged.",
      i.kind === "proforma" ? "A tax invoice will be issued after the trip." : "",
      "This is a computer-generated document.",
    ].filter(Boolean),
    notes: data.notes,
    signatory: { forName: data.supplier.legalName, name: data.supplier.signatoryName, title: data.supplier.signatoryTitle || "Authorised signatory" },
    footer: { thanks: data.supplier.thanks || "Thank you for travelling with us.", contact: [data.supplier.website, data.supplier.phone, data.supplier.email].filter(Boolean) },
    watermark: i.status === "cancelled" ? "CANCELLED" : i.test ? "TEST" : i.status === "draft" ? "DRAFT" : null,
  };
}

/** Supplier snapshot for a document, from the live billing settings. */
export function supplierSnapshot(b: BillingSettings): DocData["supplier"] {
  const skip = new Set(["prefixes", "quotationTerms", "voucherNotes", "quoteValidDays"]);
  return Object.fromEntries(Object.entries(b).filter(([k]) => !skip.has(k))) as DocData["supplier"];
}

export interface QuotationViewInput {
  number: string | null;
  date: string;
  validUntil: string | null;
  customer: CustomerSnapshot;
  serviceType: ServiceType;
  trip: Pair[];
  vehicle: Pair[];
  lines: DocLine[];
  discount: number;
  gstRate: number;
  enquiryRef: string;
  notes: string[];
  settings: BillingSettings;
  test: boolean;
  logoPath: string | null;
}

export function quotationView(q: QuotationViewInput): DocView {
  const sup = supplierSnapshot(q.settings);
  const tax: TaxSetup = { registered: q.settings.gstRegistered, rate: q.gstRate, sac: q.settings.sac, intraState: true, placeOfSupply: "", reverseCharge: false };
  const t = computeTotals(q.lines, q.discount, tax);
  const number = q.number ?? "Draft";
  return {
    type: "quotation",
    title: "QUOTATION",
    subtitle: q.validUntil ? `Valid until ${formatDateIN(q.validUntil)}` : undefined,
    number,
    meta: filled([["Quotation No.", number], ["Date", formatDateIN(q.date)], ["Enquiry", q.enquiryRef]]),
    brand: { name: sup.brandName, tagline: sup.tagline, logoPath: q.logoPath },
    supplier: supplierParty(sup),
    customer: customerParty(q.customer, null, "Prepared for"),
    reference: [],
    trip: { heading: `Trip details · ${SERVICE_LABEL[q.serviceType]}`, pairs: q.trip },
    vehicle: q.vehicle,
    lines: printedLines(q.lines),
    showQty: hasQty(printedLines(q.lines)),
    totals: { rows: totalsRows(t, tax), totalLabel: "Quoted total", total: t.total, words: rupeesInWords(t.total) },
    payment: null,
    terms: q.settings.quotationTerms,
    declarations: [tax.registered ? `GST at ${q.gstRate}% is included in the quoted total.` : "No GST is charged.", "This is a computer-generated document."],
    notes: q.notes,
    signatory: { forName: sup.legalName, name: sup.signatoryName, title: sup.signatoryTitle || "Authorised signatory" },
    footer: { thanks: "We look forward to having you on board.", contact: [sup.website, sup.phone, sup.email].filter(Boolean) },
    watermark: q.test ? "TEST" : q.number ? null : "DRAFT",
  };
}

export interface ReceiptViewInput {
  receiptNumber: string;
  payment: PaymentRow & { notes: string };
  customer: CustomerSnapshot;
  booking: { reference: string; serviceType: ServiceType; documentNumber: string };
  settings: BillingSettings;
  voided: boolean;
  test: boolean;
  logoPath: string | null;
}

export function receiptView(r: ReceiptViewInput): DocView {
  const sup = supplierSnapshot(r.settings);
  const refund = r.payment.kind === "refund";
  const kindLabel = { advance: "Advance payment", balance: "Balance payment", other: "Payment", refund: "Refund paid to customer" }[r.payment.kind] ?? "Payment";
  return {
    type: "receipt",
    title: refund ? "REFUND VOUCHER" : "RECEIPT",
    number: r.receiptNumber,
    meta: filled([["Receipt No.", r.receiptNumber], ["Date", formatDateIN(r.payment.date)], ["Booking ID", r.booking.reference], ["Invoice", r.booking.documentNumber]]),
    brand: { name: sup.brandName, tagline: sup.tagline, logoPath: r.logoPath },
    supplier: supplierParty(sup),
    customer: customerParty(r.customer, null, refund ? "Paid to" : "Received from"),
    reference: [],
    trip: { heading: "", pairs: [] },
    vehicle: [],
    lines: [{ label: `${kindLabel} for booking ${r.booking.reference}`, detail: [modeLabel(r.payment.mode), r.payment.reference].filter(Boolean).join(" · "), amount: r.payment.amount }],
    showQty: false,
    totals: { rows: [], totalLabel: refund ? "Amount refunded" : "Amount received", total: r.payment.amount, words: rupeesInWords(r.payment.amount) },
    payment: null,
    terms: [],
    declarations: [r.payment.notes, "This is a computer-generated receipt."].filter(Boolean),
    notes: [],
    signatory: { forName: sup.legalName, name: sup.signatoryName, title: sup.signatoryTitle || "Authorised signatory" },
    footer: { thanks: sup.thanks || "Thank you for travelling with us.", contact: [sup.website, sup.phone, sup.email].filter(Boolean) },
    watermark: r.voided ? "CANCELLED" : r.test ? "TEST" : null,
  };
}

export interface VoucherViewInput {
  booking: BookingSnapshot & { status: string };
  customer: CustomerSnapshot;
  pickupInstructions: string[];
  amountDue: { total: number; received: number } | null;
  payments: PaymentRow[];
  settings: BillingSettings;
  test: boolean;
  logoPath: string | null;
}

export function voucherView(v: VoucherViewInput): DocView {
  const sup = supplierSnapshot(v.settings);
  return {
    type: "voucher",
    title: "BOOKING VOUCHER",
    subtitle: "Booking confirmed",
    number: v.booking.reference,
    meta: filled([["Booking ID", v.booking.reference], ["Booked on", formatDateIN(v.booking.bookingDate)], ["Service", SERVICE_LABEL[v.booking.serviceType]], ["Status", v.booking.status]]),
    brand: { name: sup.brandName, tagline: sup.tagline, logoPath: v.logoPath },
    supplier: supplierParty(sup),
    customer: customerParty(v.customer, null, "Guest"),
    reference: filled([["Enquiry", v.booking.enquiryRef], ["Quotation", v.booking.quotationRef]]),
    trip: { heading: `Trip details · ${SERVICE_LABEL[v.booking.serviceType]}`, pairs: v.booking.trip },
    vehicle: v.booking.vehicle,
    lines: [],
    showQty: false,
    totals: null,
    payment: v.amountDue ? paymentBlock(v.amountDue.total, v.payments, 0, sup, true, "Booking total") : null,
    terms: v.settings.voucherNotes,
    declarations: ["Please carry this voucher and a photo ID. Share the booking ID with the driver."],
    notes: v.pickupInstructions,
    signatory: { forName: sup.legalName, name: sup.signatoryName, title: sup.signatoryTitle || "Authorised signatory" },
    footer: { thanks: sup.thanks || "Thank you for travelling with us.", contact: [sup.website, sup.phone, sup.email].filter(Boolean) },
    watermark: v.test ? "TEST" : null,
  };
}

export type { DocLine, DocType, DocView, Pair };
