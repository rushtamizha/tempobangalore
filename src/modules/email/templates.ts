import { BRAND_BYLINE } from "@/lib/brand";
import { escapeHtml as e } from "@/lib/security/sanitize";
import { formatDateTime, formatINR } from "@/lib/utils";
import type { FareResult } from "@/modules/fares/engine";
import { describeJourney } from "@/modules/bookings/describe";
import type { Journey } from "@/modules/bookings/schemas";

const BRAND = "#3B82F6";

function layout(title: string, body: string, siteName = "TTBooking.in") {
  return `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${BRAND};color:#fff;padding:20px 24px"><div style="font-size:18px;font-weight:bold;line-height:1.2">${e(siteName)}</div><div style="font-size:13px;line-height:1.4;margin-top:2px">${e(BRAND_BYLINE)}</div></td></tr>
<tr><td style="padding:24px"><h1 style="font-size:20px;margin:0 0 16px">${e(title)}</h1>${body}</td></tr>
<tr><td style="padding:16px 24px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0">This is a transactional email about your enquiry with ${e(siteName)}.</td></tr>
</table></td></tr></table></body></html>`;
}

const row = (k: string, v: string) =>
  `<tr><td style="padding:6px 0;color:#64748b;width:40%;vertical-align:top">${e(k)}</td><td style="padding:6px 0;font-weight:600">${e(v)}</td></tr>`;
const table = (rows: string) => `<table role="presentation" width="100%" style="font-size:14px;border-collapse:collapse">${rows}</table>`;

function journeyRows(j: Journey) {
  return describeJourney(j).map(([k, v]) => row(k, v)).join("");
}

function fareHtml(fare: FareResult) {
  if (fare.kind === "quote") return `<p style="font-size:14px">Fare: <strong>Custom quote</strong>. Our team will share the final price.</p>`;
  const outstation = fare.distanceKm != null;
  const distance = outstation ? row("Distance by road", `${fare.distanceKm} km, one way`) : "";
  const lines = fare.lines.map((l) => row(l.label, (outstation || fare.airportKm != null) && l.formula ? `${formatINR(l.amount)} (${l.formula.charAt(0).toLowerCase()}${l.formula.slice(1)})` : formatINR(l.amount))).join("");
  const disc = fare.discount ? row(`Discount (${fare.discount.label})`, `− ${formatINR(fare.discount.amount)}`) : "";
  const tax = fare.tax ? row(`GST (${fare.taxPercent}%)`, formatINR(fare.tax)) : "";
  const extras = outstation ? `<p style="font-size:13px;color:#64748b;margin:8px 0 0">Not included: ${e(fare.exclusions.join(", "))}.</p>` : "";
  return table(distance + lines + disc + tax + row("Estimated total", formatINR(fare.total))) + extras;
}

// The pickup and drop places come from journeyRows; the form no longer asks for a separate pickup address.
export function enquiryAdminEmail(d: { name: string; phone: string; email: string; journey: Journey; category?: string; capacity?: number; notes?: string; adminUrl: string }) {
  return {
    subject: `New enquiry from ${d.name}: ${describeJourney(d.journey)[0]?.[1] ?? ""}`,
    html: layout("New booking enquiry", table(
      row("Name", d.name) + row("Mobile", d.phone) + (d.email ? row("Email", d.email) : "") + journeyRows(d.journey) +
      (d.category ? row("Vehicle class", d.category) : "") + (d.capacity ? row("Passengers", String(d.capacity)) : "") +
      (d.notes ? row("Notes", d.notes) : ""),
    ) + `<p><a href="${e(d.adminUrl)}" style="color:${BRAND}">Open in admin</a></p>`),
  };
}

export interface BookingEmailData {
  siteName: string;
  guestName: string;
  phone: string;
  contactEmail: string;
  vehicleName: string;
  journey: Journey;
  fare: FareResult;
  viewUrl: string;
  cancellationTerms: string;
  supportPhone: string;
}

/** Subject/HTML may contain {{REFERENCE}} which the database fills in transactionally. */
export function bookingCustomerEmail(d: BookingEmailData) {
  return {
    subject: "Booking request received: {{REFERENCE}}",
    html: layout("We've received your booking request", `
<p style="font-size:14px">Hi ${e(d.guestName)}, thank you for choosing ${e(d.siteName)}. Your reference is <strong>{{REFERENCE}}</strong>.</p>
<p style="font-size:14px;background:#eff6ff;border-radius:10px;padding:12px">This is a <strong>request</strong>, not yet a confirmation. Our team will check availability and confirm by phone and email.</p>
${table(row("Vehicle", d.vehicleName) + journeyRows(d.journey))}
<h2 style="font-size:16px;margin:20px 0 8px">Fare estimate</h2>${fareHtml(d.fare)}
<p style="font-size:13px;color:#475569">${e(d.cancellationTerms)}</p>
<p><a href="${e(d.viewUrl)}" style="display:inline-block;background:${BRAND};color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none">View booking status</a></p>
<p style="font-size:13px">Questions? Call ${e(d.supportPhone)}.</p>`, d.siteName),
  };
}

export function bookingAdminEmail(d: BookingEmailData & { adminUrl: string }) {
  return {
    subject: "New booking request {{REFERENCE}} for " + d.vehicleName,
    html: layout("New booking request", `
${table(row("Reference", "{{REFERENCE}}") + row("Guest", d.guestName) + row("Mobile", d.phone) + (d.contactEmail ? row("Email", d.contactEmail) : "") +
  row("Vehicle", d.vehicleName) + journeyRows(d.journey))}
<h2 style="font-size:16px;margin:20px 0 8px">Fare snapshot</h2>${fareHtml(d.fare)}
<p><a href="${e(d.adminUrl)}" style="color:${BRAND}">Review & confirm in admin</a></p>`, d.siteName),
  };
}

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  confirmed: { title: "Your booking is confirmed", body: "Our team has confirmed your booking." },
  assigned: { title: "Your vehicle has been assigned", body: "We've assigned a vehicle to your trip and will share the driver's details before pickup." },
  completed: { title: "Thank you for travelling with us", body: "Your trip is marked complete. We hope you had a great journey." },
  cancelled: { title: "Your booking has been cancelled", body: "Your booking has been cancelled. If this is unexpected, please contact us." },
  declined: { title: "We couldn't confirm your booking", body: "Unfortunately we are unable to fulfil this request. Please contact us for alternatives." },
};

export function bookingStatusEmail(d: { siteName: string; reference: string; guestName: string; status: string; when: string; vehicleName: string; viewUrl: string; note?: string | null; supportPhone: string }) {
  const c = STATUS_COPY[d.status] ?? { title: "Booking update", body: "Your booking has been updated." };
  return {
    subject: `${c.title} (${d.reference})`,
    html: layout(c.title, `<p style="font-size:14px">Hi ${e(d.guestName)},</p>
<p style="font-size:14px">${e(c.body)}</p>
${table(row("Reference", d.reference) + row("Vehicle", d.vehicleName) + row("Pickup", formatDateTime(d.when)))}
${d.note ? `<p style="font-size:14px">${e(d.note)}</p>` : ""}
<p><a href="${e(d.viewUrl)}" style="color:${BRAND}">View booking</a> · Call ${e(d.supportPhone)}</p>`, d.siteName),
  };
}

/** Invoice, receipt, voucher or quotation: a short note with a secure link to the PDF. */
export function documentEmail(d: { siteName: string; title: string; name: string; intro: string; rows: [string, string][]; linkLabel: string; url: string; supportPhone: string }) {
  return {
    subject: `${d.title} from ${d.siteName}`,
    html: layout(d.title, `<p style="font-size:14px">Hi ${e(d.name)},</p>
<p style="font-size:14px">${e(d.intro)}</p>
${table(d.rows.map(([k, v]) => row(k, v)).join(""))}
<p style="margin:20px 0"><a href="${e(d.url)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${e(d.linkLabel)}</a></p>
<p style="font-size:13px;color:#64748b">Questions? Call ${e(d.supportPhone)}.</p>`, d.siteName),
  };
}
