// Sample PDFs of every document type (invoice per service type, proforma, credit note, quotation, receipt, voucher,
// customer statement)
// built from placeholder business data, without the database. Run: npm run pdf:samples  →  docs/samples/*.pdf
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  computeTotals, financialDocView, quotationView, receiptView, statementView, supplierSnapshot, tripPairs, vehiclePairs, voucherView,
  type BillingSettings, type CustomerSnapshot, type DocData, type ServiceType,
} from "@/modules/crm/documents/model";
import { PDF_LOGO_PATH, renderPdf } from "@/modules/crm/pdf/render";

const OUT = path.resolve(process.argv[2] ?? "docs/samples");
mkdirSync(OUT, { recursive: true });

const settings: BillingSettings = {
  legalName: "Sample Legal Name Pvt Ltd", brandName: "TTBooking.in", tagline: "Tempo Traveller and Force Urbania rentals in Bangalore",
  address: "Sample street, Sample area\nBengaluru 560001, Karnataka", stateName: "Karnataka", stateCode: "29", gstin: "29ABCDE1234F1Z5", pan: "ABCDE1234F",
  phone: "+91 00000 00000", email: "bookings@ttbooking.in", website: "ttbooking.in", gstRegistered: true, gstRate: 5, sac: "996601", taxConfirmed: false,
  prefixes: { invoice: "TTB", proforma: "PI", credit: "CN", debit: "DN", receipt: "RCPT", quotation: "QT" },
  bank: { accountName: "Sample Legal Name Pvt Ltd", bankName: "Sample Bank", accountNumber: "000000000000", ifsc: "SMPL0000000", upiId: "sample@upi" },
  signatoryName: "Sample Signatory", signatoryTitle: "Authorised signatory",
  invoiceTerms: ["Payment is due before the trip starts unless agreed otherwise.", "Tolls, parking and state permits are charged at actuals unless included above.", "Extra kilometres and hours are billed at the rates shown in the quotation."],
  quotationTerms: ["Prices are valid until the date shown.", "A booking is confirmed once the advance is received.", "Tolls, parking and permits are extra unless listed."],
  voucherNotes: ["The driver will call you 30 minutes before pickup.", "Please share this booking ID with the driver."],
  thanks: "Thank you for travelling with TTBooking.in.", quoteValidDays: 7,
};
const customer: CustomerSnapshot = { name: "Priya Raman", company: "", phone: "+91 98765 43210", email: "priya@example.com", address: "12, 4th Cross, Indiranagar\nBengaluru 560038", gstin: "", stateName: "Karnataka", stateCode: "29" };
const corporate: CustomerSnapshot = { ...customer, name: "Arun Kumar", company: "Example Tech Pvt Ltd", gstin: "33AAACE1234M1Z2", stateName: "Tamil Nadu", stateCode: "33", address: "Example Towers, OMR\nChennai 600096" };

const vehicle = vehiclePairs({ category: "Tempo Traveller", model: "13 Seater Tempo Traveller", seats: 13, ac: true, registration: "KA 01 AB 1234", driverName: "Ravi", driverPhone: "+91 90000 11111" }, false);
const voucherVehicle = vehiclePairs({ category: "Tempo Traveller", model: "13 Seater Tempo Traveller", seats: 13, ac: true, registration: "KA 01 AB 1234", driverName: "Ravi", driverPhone: "+91 90000 11111" }, true);

type Case = { service: ServiceType; journey: Record<string, unknown>; details: Record<string, unknown>; start: string; end: string; lines: DocData["lines"]; discount?: number; customer?: CustomerSnapshot; startKm?: number; endKm?: number; fare?: { includedKm: number | null; distanceKm: number | null; extraKmRate: number | null; extraHourRate: number | null } };
const cases: Case[] = [
  { service: "airport", journey: { tripType: "airport", direction: "pickup", airportCode: "BLR", terminal: "Terminal 2", location: { label: "Whitefield, Bengaluru" }, pickupAt: "2026-12-05T06:30" },
    details: { flightNumber: "6E 2134", flightTime: "06:10 arrival", dropAddress: "Prestige Shantiniketan, Whitefield" }, start: "2026-12-05T01:00:00Z", end: "2026-12-05T03:00:00Z",
    lines: [{ label: "Airport pickup, 13 seater", detail: "Includes 45 km", amount: 3200 }, { label: "Waiting charges", qty: 1, rate: 250, amount: 250 }, { label: "Parking at airport", amount: 150 }] },
  { service: "local", journey: { tripType: "local", pickup: { label: "MG Road, Bengaluru" }, packageKey: "8-80", pickupAt: "2026-12-06T09:00" },
    details: { extraHours: 1 }, start: "2026-12-06T03:30:00Z", end: "2026-12-06T12:30:00Z", startKm: 12010, endKm: 12105,
    lines: [{ label: "Local package 8 hrs / 80 km", amount: 4200 }, { label: "Extra kilometres", qty: 15, rate: 22, amount: 330 }, { label: "Extra hours", qty: 1, rate: 300, amount: 300 }] },
  { service: "round_trip", journey: { tripType: "round_trip", pickup: { label: "Bengaluru" }, destination: { label: "Madikeri, Coorg" }, pickupAt: "2026-12-10T05:30", returnAt: "2026-12-12T20:00" },
    details: { route: "Bengaluru → Mysuru → Madikeri → Bengaluru", minKmPerDay: 250 }, start: "2026-12-10T00:00:00Z", end: "2026-12-12T14:30:00Z", startKm: 20000, endKm: 20812,
    fare: { includedKm: 750, distanceKm: 260, extraKmRate: 26, extraHourRate: null },
    lines: [{ label: "Outstation round trip", detail: "750 km × ₹26 per km", qty: 750, rate: 26, amount: 19500 }, { label: "Extra kilometres", qty: 62, rate: 26, amount: 1612 }, { label: "Driver allowance", qty: 3, rate: 500, amount: 1500 }, { label: "Night allowance", qty: 2, rate: 500, amount: 1000 }, { label: "Tolls and parking", amount: 640 }], discount: 500 },
  { service: "one_way", journey: { tripType: "one_way", pickup: { label: "Koramangala, Bengaluru" }, destination: { label: "Chennai" }, pickupAt: "2026-12-14T07:00" },
    details: {}, start: "2026-12-14T01:30:00Z", end: "2026-12-14T09:30:00Z", fare: { includedKm: 350, distanceKm: 346, extraKmRate: null, extraHourRate: null }, customer: corporate,
    lines: [{ label: "One way drop, Bengaluru to Chennai", detail: "Minimum 350 km", qty: 350, rate: 28, amount: 9800 }, { label: "Driver allowance", amount: 500 }, { label: "Tamil Nadu permit", amount: 1200 }] },
  { service: "package", journey: { tripType: "round_trip", pickup: { label: "Bengaluru" }, destination: { label: "Ooty" }, pickupAt: "2026-12-20T06:00", returnAt: "2026-12-22T20:00" },
    details: { packageName: "Ooty weekend, 3 days", destination: "Ooty and Coonoor", daysNights: "3 days, 2 nights", inclusions: "Vehicle, driver, fuel, tolls, permit, driver stay" },
    start: "2026-12-20T00:30:00Z", end: "2026-12-22T14:30:00Z", lines: [{ label: "Ooty weekend package, 13 seater", amount: 24000 }, { label: "Package discount", amount: 0 }], discount: 1000 },
  { service: "custom", journey: { tripType: "one_way", pickup: { label: "Hebbal" }, destination: { label: "Nandi Hills" } },
    details: { description: "Wedding guest shuttle, 3 pickups", journey: "Hebbal hotels to Nandi Hills venue and back" }, start: "2026-12-26T02:30:00Z", end: "2026-12-26T14:30:00Z",
    lines: [{ label: "Wedding shuttle, full day", amount: 7500 }, { label: "Decoration on vehicle (approved)", amount: 1500 }] },
];

async function main() {
  const sup = supplierSnapshot(settings);
  let n = 1;
  for (const c of cases) {
    const cust = c.customer ?? customer;
    const intra = !cust.gstin || cust.stateCode === settings.stateCode;
    const data: DocData = {
      supplier: sup, customer: cust,
      booking: {
        reference: `TIB26112500${100 + n}`, bookingDate: "2026-11-25", serviceType: c.service, enquiryRef: "ENQ-2041", quotationRef: c.service === "package" ? "QT/26-27/0007" : "", customerRef: c.customer ? "PO-7781" : "",
        trip: tripPairs({ serviceType: c.service, journey: c.journey, tripDetails: c.details, pickupAddress: "", startAt: c.start, endAt: c.end, passengers: 11, airportName: "Kempegowda International Airport", startKm: c.startKm ?? null, endKm: c.endKm ?? null, fare: c.fare ?? null }),
        vehicle,
      },
      lines: c.lines, discount: c.discount ?? 0,
      tax: { registered: true, rate: 5, sac: "996601", intraState: intra, placeOfSupply: intra ? "Karnataka (29)" : `${cust.stateName} (${cust.stateCode})`, reverseCharge: false },
      notes: [], terms: settings.invoiceTerms,
    };
    const total = computeTotals(data.lines, data.discount, data.tax).total;
    const view = financialDocView({
      kind: "invoice", number: `TTB/26-27/000${n}`, date: "2026-11-25", status: "issued", data, credits: 0, test: false, logoPath: PDF_LOGO_PATH,
      payments: [
        { date: "20 Nov 2026", mode: "upi", reference: "UPI 4471 2290", receipt: "RCPT/26-27/0011", amount: Math.round(total * 0.3), kind: "advance" },
        ...(n % 2 ? [{ date: "25 Nov 2026", mode: "cash", reference: "", receipt: "RCPT/26-27/0014", amount: total - Math.round(total * 0.3), kind: "balance" }] : []),
      ],
    });
    writeFileSync(path.join(OUT, `invoice-${c.service}.pdf`), await renderPdf(view));
    if (c.service === "round_trip") {
      writeFileSync(path.join(OUT, "proforma-round_trip.pdf"), await renderPdf(financialDocView({ kind: "proforma", number: "PI/26-27/0003", date: "2026-11-20", status: "issued", data: { ...data, lines: [{ label: "Advance for outstation round trip", detail: "30% of the quoted total", amount: 7380 }], discount: 0 }, payments: [], credits: 0, test: false, logoPath: PDF_LOGO_PATH })));
      writeFileSync(path.join(OUT, "credit_note-round_trip.pdf"), await renderPdf(financialDocView({ kind: "credit_note", number: "CN/26-27/0001", date: "2026-11-26", status: "issued", data: { ...data, lines: [{ label: "Reduction: one day less than invoiced", amount: 2000 }], discount: 0, against: { number: "TTB/26-27/0003", date: "2026-11-25" } }, payments: [], credits: 0, test: false, logoPath: PDF_LOGO_PATH })));
      writeFileSync(path.join(OUT, "quotation-round_trip.pdf"), await renderPdf(quotationView({ number: "QT/26-27/0007", date: "2026-11-18", validUntil: "2026-11-25", customer, serviceType: "round_trip", trip: data.booking.trip, vehicle, lines: c.lines.slice(0, 4), discount: 500, gstRate: 5, enquiryRef: "ENQ-2041", notes: ["Includes driver, fuel and AC."], settings, test: false, logoPath: PDF_LOGO_PATH })));
      writeFileSync(path.join(OUT, "receipt-advance.pdf"), await renderPdf(receiptView({ receiptNumber: "RCPT/26-27/0011", payment: { date: "2026-11-20", mode: "upi", reference: "UPI 4471 2290", receipt: "RCPT/26-27/0011", amount: 7380, kind: "advance", notes: "" }, customer, booking: { reference: data.booking.reference, serviceType: "round_trip", documentNumber: "PI/26-27/0003" }, settings, voided: false, test: false, logoPath: PDF_LOGO_PATH })));
      writeFileSync(path.join(OUT, "voucher-round_trip.pdf"), await renderPdf(voucherView({ booking: { ...data.booking, vehicle: voucherVehicle, status: "Confirmed" }, customer, pickupInstructions: ["Pickup from the main gate. The driver will wait 15 minutes."], amountDue: { total, received: 7380 }, payments: [{ date: "20 Nov 2026", mode: "upi", reference: "UPI 4471 2290", receipt: "RCPT/26-27/0011", amount: 7380, kind: "advance" }], settings, test: false, logoPath: PDF_LOGO_PATH })));
    }
    n++;
  }
  // Four bookings: two paid trips, a cancelled one with a charge and a refund, and an upcoming one with its advance.
  writeFileSync(path.join(OUT, "statement.pdf"), await renderPdf(statementView({
    date: "2026-12-10", customer, settings, test: false, logoPath: PDF_LOGO_PATH,
    bookings: [
      { reference: "TIB26110500021", serviceType: "airport", status: "completed", startAt: "2026-11-05T01:00:00Z", endAt: "2026-11-05T03:00:00Z", journey: cases[0]!.journey, pickupAddress: "", vehicle: "13 Seater Tempo Traveller", amount: 3780 },
      { reference: "TIB26111800034", serviceType: "local", status: "completed", startAt: "2026-11-18T03:30:00Z", endAt: "2026-11-18T12:30:00Z", journey: cases[1]!.journey, pickupAddress: "", vehicle: "13 Seater Tempo Traveller", amount: 5072 },
      { reference: "TIB26120200051", serviceType: "one_way", status: "cancelled", startAt: "2026-12-02T01:30:00Z", endAt: "2026-12-02T09:30:00Z", journey: cases[3]!.journey, pickupAddress: "", vehicle: "Force Urbania 16 Seater", amount: 1000 },
      { reference: "TIB26121400063", serviceType: "round_trip", status: "confirmed", startAt: "2026-12-14T00:00:00Z", endAt: "2026-12-16T14:30:00Z", journey: cases[2]!.journey, pickupAddress: "", vehicle: "17 Seater Tempo Traveller", amount: 24940 },
    ],
    payments: [
      { date: "05 Nov 2026", booking: "TIB26110500021", mode: "upi", reference: "UPI 4471 2290", receipt: "RCPT/26-27/0009", amount: 3780, kind: "balance" },
      { date: "15 Nov 2026", booking: "TIB26111800034", mode: "upi", reference: "UPI 5530 1184", receipt: "RCPT/26-27/0012", amount: 1500, kind: "advance" },
      { date: "18 Nov 2026", booking: "TIB26111800034", mode: "cash", reference: "", receipt: "RCPT/26-27/0015", amount: 3572, kind: "balance" },
      { date: "25 Nov 2026", booking: "TIB26120200051", mode: "upi", reference: "UPI 6612 0047", receipt: "RCPT/26-27/0017", amount: 3000, kind: "advance" },
      { date: "03 Dec 2026", booking: "TIB26120200051", mode: "bank_transfer", reference: "NEFT 99321", receipt: "RCPT/26-27/0019", amount: 2000, kind: "refund" },
      { date: "08 Dec 2026", booking: "TIB26121400063", mode: "upi", reference: "UPI 7720 3318", receipt: "RCPT/26-27/0021", amount: 7500, kind: "advance" },
    ],
  })));
  console.log("rendered", OUT);
}

main().catch((e) => { console.error(e); process.exit(1); });
