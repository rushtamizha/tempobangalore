/*
 * CRM labels and small pure helpers shared by server code and admin screens (no database, no secrets).
 */
import type { ServiceType } from "./documents/model";

export type { ServiceType };
export { SERVICE_LABEL } from "./documents/model";

export const SERVICE_TYPES: ServiceType[] = ["airport", "local", "round_trip", "one_way", "package", "custom"];

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending_confirmation: "Waiting for confirmation",
  confirmed: "Confirmed",
  assigned: "Vehicle assigned",
  in_progress: "Trip in progress",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
};

export const ENQUIRY_STATUS_LABEL: Record<string, string> = {
  new: "New", contacted: "Contacted", quoted: "Quoted", converted: "Booked", closed: "Lost", spam: "Spam",
};

export const QUOTATION_STATUS_LABEL: Record<string, string> = {
  draft: "Draft", sent: "Sent", accepted: "Accepted", rejected: "Rejected", expired: "Expired",
};

export const DOC_KIND_LABEL: Record<string, string> = {
  proforma: "Proforma invoice", invoice: "Invoice", credit_note: "Credit note", debit_note: "Debit note",
};

export const PAYMENT_MODES = [
  { value: "upi", label: "UPI" }, { value: "bank_transfer", label: "Bank transfer" }, { value: "cash", label: "Cash" },
  { value: "card", label: "Card" }, { value: "cheque", label: "Cheque" }, { value: "other", label: "Other" },
] as const;
export const PAYMENT_MODE_LABEL: Record<string, string> = Object.fromEntries(PAYMENT_MODES.map((m) => [m.value, m.label]));

export const PAYMENT_KINDS = [
  { value: "advance", label: "Advance" }, { value: "balance", label: "Balance payment" },
  { value: "other", label: "Other payment" }, { value: "refund", label: "Refund to customer" },
] as const;
export const PAYMENT_KIND_LABEL: Record<string, string> = Object.fromEntries(PAYMENT_KINDS.map((m) => [m.value, m.label]));

export const CHARGE_KINDS = [
  { value: "extra_km", label: "Extra kilometres" }, { value: "extra_hour", label: "Extra hours" },
  { value: "driver_allowance", label: "Driver allowance" }, { value: "night_allowance", label: "Night allowance" },
  { value: "toll", label: "Toll" }, { value: "parking", label: "Parking" }, { value: "permit", label: "State permit" },
  { value: "waiting", label: "Waiting charges" }, { value: "other", label: "Other" },
] as const;
export const CHARGE_KIND_LABEL: Record<string, string> = Object.fromEntries(CHARGE_KINDS.map((m) => [m.value, m.label]));

export const COST_TO = [
  { value: "none", label: "No cost to us" }, { value: "vendor", label: "We owe the vendor" }, { value: "company", label: "We paid it ourselves" },
] as const;

export const BOOKING_SOURCES = [
  { value: "phone", label: "Phone call" }, { value: "whatsapp", label: "WhatsApp" }, { value: "email", label: "Email" },
  { value: "walk_in", label: "Walk-in" }, { value: "referral", label: "Referral" }, { value: "website", label: "Website" },
] as const;
export const SOURCE_LABEL: Record<string, string> = Object.fromEntries(BOOKING_SOURCES.map((m) => [m.value, m.label]));

export const TASK_KINDS = [
  { value: "follow_up", label: "Follow-up" }, { value: "call", label: "Call" }, { value: "payment", label: "Collect payment" },
  { value: "document", label: "Send document" }, { value: "other", label: "Other" },
] as const;
export const TASK_KIND_LABEL: Record<string, string> = Object.fromEntries(TASK_KINDS.map((m) => [m.value, m.label]));

/** Extra trip fields per service type. Keys match what the printed documents read (documents/model.ts tripPairs). */
export const TRIP_EXTRA_FIELDS: Record<ServiceType, { key: string; label: string; type?: "number" | "textarea"; placeholder?: string }[]> = {
  airport: [
    { key: "flightNumber", label: "Flight number", placeholder: "6E 2134" },
    { key: "flightTime", label: "Flight time", placeholder: "06:10 arrival" },
    { key: "dropAddress", label: "Drop address" },
    { key: "waiting", label: "Waiting time", placeholder: "45 minutes" },
  ],
  local: [
    { key: "packageName", label: "Package name", placeholder: "8 hrs / 80 km" },
    { key: "extraKm", label: "Extra kilometres", type: "number" },
    { key: "extraHours", label: "Extra hours", type: "number" },
  ],
  round_trip: [
    { key: "route", label: "Destination and route", placeholder: "Bengaluru → Mysuru → Bengaluru" },
    { key: "minKmPerDay", label: "Minimum km per day", type: "number" },
  ],
  one_way: [],
  package: [
    { key: "packageName", label: "Package name" },
    { key: "destination", label: "Destination" },
    { key: "daysNights", label: "Days and nights", placeholder: "3 days, 2 nights" },
    { key: "inclusions", label: "Inclusions", type: "textarea" },
  ],
  custom: [
    { key: "description", label: "Service description", type: "textarea" },
    { key: "journey", label: "Journey", placeholder: "Bengaluru to Coorg and back" },
  ],
};

/** The 13-step workflow from the CRM plan, as shown on each booking. */
export const BOOKING_STAGES = [
  "Enquiry", "Follow-up", "Quotation", "Confirmation", "Advance invoice", "Booking voucher", "Vendor", "Vehicle and driver",
  "Trip", "Completion", "Final collection", "Vendor settlement", "Profit",
] as const;

export interface StageFacts {
  hasEnquiry: boolean;
  followedUp: boolean;
  hasQuotation: boolean;
  status: string;
  hasProforma: boolean;
  hasVoucher: boolean;
  hasVendor: boolean;
  hasVehicleAndDriver: boolean;
  balanceDue: number;
  vendorBalance: number;
  settled: boolean;
}

/** Which stages are done. A booking made directly (no enquiry) still shows the earlier stages as skipped. */
export function stageProgress(f: StageFacts): ("done" | "skipped" | "current" | "todo")[] {
  const confirmed = ["confirmed", "assigned", "in_progress", "completed"].includes(f.status);
  const started = ["in_progress", "completed"].includes(f.status);
  const completed = f.status === "completed";
  const done = [
    f.hasEnquiry, f.followedUp, f.hasQuotation, confirmed, f.hasProforma, f.hasVoucher, f.hasVendor || f.hasVehicleAndDriver,
    f.hasVehicleAndDriver, started, completed, completed && f.balanceDue <= 0.5, completed && f.vendorBalance <= 0.5, f.settled,
  ];
  let currentSet = false;
  return done.map((d, i) => {
    if (d) return "done";
    if (i < 3 && confirmed) return "skipped";
    if (!currentSet && !["cancelled", "declined"].includes(f.status)) { currentSet = true; return "current"; }
    return "todo";
  });
}

/** Website trip types are a subset of service types; packages and custom trips are stored as the nearest one. */
export function tripTypeFor(service: ServiceType, startLocal: string, endLocal: string): "airport" | "local" | "round_trip" | "one_way" {
  if (service === "airport" || service === "local" || service === "round_trip" || service === "one_way") return service;
  return startLocal.slice(0, 10) === endLocal.slice(0, 10) ? "local" : "round_trip";
}

export interface TripForm {
  pickup: string;
  destination: string;
  startAt: string; // IST wall clock "YYYY-MM-DDTHH:mm"
  endAt: string;
  direction: "pickup" | "drop";
  airport: string;
  terminal: string;
  packageKey: string; // "8-80"
  passengers: number | null;
  extra: Record<string, string>;
}

/** Customer fields used by the enquiry, quotation and new-booking forms. Kept here so server pages can build them too. */
export interface CustomerValue { name: string; phone: string; email: string; company: string; address: string; gstin: string; state: string; stateCode: string }
export const emptyCustomer = (): CustomerValue => ({ name: "", phone: "", email: "", company: "", address: "", gstin: "", state: "", stateCode: "" });

export const emptyTrip = (): TripForm => ({
  pickup: "", destination: "", startAt: "", endAt: "", direction: "pickup", airport: "BLR", terminal: "Terminal 1",
  packageKey: "8-80", passengers: null, extra: {},
});

/** The website's journey shape, so older screens and emails can still describe staff-made bookings. */
export function journeyFromTrip(service: ServiceType, t: TripForm): Record<string, unknown> {
  const type = tripTypeFor(service, t.startAt, t.endAt || t.startAt);
  const place = (label: string) => ({ label: label || "To be confirmed" });
  switch (type) {
    case "airport":
      return { tripType: "airport", direction: t.direction, airportCode: t.airport || "BLR", terminal: t.terminal || "Terminal 1", location: place(t.pickup), pickupAt: t.startAt };
    case "local":
      return { tripType: "local", pickup: place(t.pickup), packageKey: /^\d{1,2}-\d{1,4}$/.test(t.packageKey) ? t.packageKey : "8-80", pickupAt: t.startAt };
    case "one_way":
      return { tripType: "one_way", pickup: place(t.pickup), destination: place(t.destination), pickupAt: t.startAt };
    default:
      return { tripType: "round_trip", pickup: place(t.pickup), destination: place(t.destination || t.extra.destination || t.extra.route || ""), pickupAt: t.startAt, returnAt: t.endAt || t.startAt };
  }
}

/** Read a stored website journey back into the form shape (enquiries and bookings). */
export function tripFromJourney(j: Record<string, unknown> | null | undefined, pickupAddress = ""): TripForm {
  const t = emptyTrip();
  if (!j) return { ...t, pickup: pickupAddress };
  const label = (p: unknown) => (p && typeof p === "object" && "label" in p ? String((p as { label: unknown }).label ?? "") : "");
  t.pickup = pickupAddress || label(j.pickup) || label(j.location);
  t.destination = label(j.destination);
  t.startAt = typeof j.pickupAt === "string" ? j.pickupAt : "";
  t.endAt = typeof j.returnAt === "string" ? j.returnAt : "";
  if (j.direction === "drop" || j.direction === "pickup") t.direction = j.direction;
  if (typeof j.airportCode === "string") t.airport = j.airportCode;
  if (typeof j.terminal === "string") t.terminal = j.terminal;
  if (typeof j.packageKey === "string") t.packageKey = j.packageKey;
  if (j.tripType === "airport") t.pickup = pickupAddress || label(j.location);
  return t;
}

/** IST wall clock "YYYY-MM-DDTHH:mm" → ISO timestamp. */
export const istToISO = (local: string) => new Date(`${local}:00+05:30`).toISOString();

/** ISO timestamp → IST wall clock "YYYY-MM-DDTHH:mm" for datetime-local inputs. */
export function isoToIst(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  return d.toISOString().slice(0, 16);
}

export const todayIST = () => isoToIst(new Date().toISOString()).slice(0, 10);

export function rupees(n: number | string | null | undefined) {
  const v = Math.round(Number(n ?? 0) * 100) / 100;
  return `₹${v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** wa.me link with a prefilled message. Indian numbers without a country code get +91. */
export function whatsappLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "");
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
