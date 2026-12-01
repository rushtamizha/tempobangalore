import { describe, expect, it } from "vitest";
import { computeTotals, documentSeries, financialYear, formatDocNumber, paymentStatus, tripPairs, vehiclePairs } from "@/modules/crm/documents/model";
import { rupeesInWords } from "@/modules/crm/pdf/words";
import { isoToIst, istToISO, journeyFromTrip, emptyTrip, stageProgress, tripTypeFor, whatsappLink } from "@/modules/crm/shared";

describe("invoice totals (GST)", () => {
  it("splits 5% GST into CGST and SGST within the state and rounds to the rupee", () => {
    const t = computeTotals([{ label: "Trip", amount: 4830 }], 0, { registered: true, rate: 5, intraState: true });
    expect(t).toMatchObject({ subtotal: 4830, taxable: 4830, cgst: 120.75, sgst: 120.75, igst: 0, total: 5072 });
    expect(t.roundOff).toBeCloseTo(0.5, 2);
  });

  it("charges IGST for another state and applies the discount before tax", () => {
    const t = computeTotals([{ label: "Trip", amount: 24252 }], 500, { registered: true, rate: 5, intraState: false });
    expect(t).toMatchObject({ discount: 500, taxable: 23752, cgst: 0, sgst: 0, igst: 1187.6, total: 24940 });
  });

  it("adds no GST when the business isn't registered, and never discounts below zero", () => {
    const t = computeTotals([{ label: "Trip", amount: 3000 }], 5000, { registered: false, rate: 5, intraState: true });
    expect(t).toMatchObject({ discount: 3000, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  });
});

describe("document numbers", () => {
  it("uses the April–March financial year", () => {
    expect(financialYear("2026-03-31")).toBe("25-26");
    expect(financialYear("2026-04-01")).toBe("26-27");
    expect(financialYear("2027-01-15")).toBe("26-27");
  });

  it("builds series and padded numbers, with a separate TEST- series", () => {
    expect(formatDocNumber(documentSeries("TTB", "2026-11-25", false), 7)).toBe("TTB/26-27/0007");
    expect(documentSeries("RCPT", "2026-11-25", true)).toBe("TEST-RCPT/26-27");
    expect(formatDocNumber("TTB/26-27", 7).length).toBeLessThanOrEqual(16); // GST rule: invoice numbers up to 16 characters
  });
});

describe("amounts in words", () => {
  it("uses Indian numbering", () => {
    expect(rupeesInWords(5072)).toMatch(/^Rupees Five Thousand Seventy[- ]Two Only$/);
    expect(rupeesInWords(250000)).toMatch(/Two Lakh Fifty Thousand/);
    expect(rupeesInWords(12000000)).toMatch(/One Crore Twenty Lakh/);
  });
});

describe("payment status", () => {
  it("is paid within 50 paise, partly paid, or unpaid", () => {
    expect(paymentStatus(5072, 5071.6)).toBe("Paid");
    expect(paymentStatus(5072, 1522)).toBe("Partially paid");
    expect(paymentStatus(5072, 0)).toBe("Unpaid");
  });
});

describe("trip rows printed per service type", () => {
  const base = { journey: {}, tripDetails: {}, pickupAddress: "MG Road", startAt: "2026-12-10T00:00:00.000Z", endAt: "2026-12-12T12:00:00.000Z", passengers: 11 };
  it("prints airport fields and hides empty ones", () => {
    const rows = tripPairs({ ...base, serviceType: "airport", journey: { direction: "pickup", airportCode: "BLR", terminal: "Terminal 2" }, tripDetails: { flightNumber: "6E 2134" } });
    const labels = rows.map(([k]) => k);
    expect(labels).toContain("Flight number");
    expect(labels).not.toContain("Waiting time");
  });
  it("counts days and nights on an outstation round trip", () => {
    const rows = Object.fromEntries(tripPairs({ ...base, serviceType: "round_trip", journey: { destination: { label: "Mysuru" } } }));
    expect(rows["Number of days"]).toBe("3 days");
    expect(rows["Nights"]).toBe("2");
  });
  it("adds the driver only on the voucher", () => {
    const v = { category: "Tempo Traveller", model: "13 Seater Tempo Traveller", seats: 13, ac: true, registration: "KA 01 AB 1234", driverName: "Ravi", driverPhone: "+91 90000 11111" };
    expect(vehiclePairs(v, false).map(([k]) => k)).not.toContain("Driver");
    expect(Object.fromEntries(vehiclePairs(v, true)).Driver).toContain("Ravi");
  });
});

describe("workflow helpers", () => {
  it("maps packages and custom trips onto website trip types", () => {
    expect(tripTypeFor("package", "2026-12-10T06:00", "2026-12-12T20:00")).toBe("round_trip");
    expect(tripTypeFor("custom", "2026-12-10T06:00", "2026-12-10T20:00")).toBe("local");
    expect(journeyFromTrip("local", { ...emptyTrip(), pickup: "MG Road", startAt: "2026-12-10T09:00", packageKey: "8-80" })).toMatchObject({ tripType: "local", packageKey: "8-80" });
  });

  it("converts IST wall-clock times both ways", () => {
    expect(istToISO("2026-12-10T09:00")).toBe("2026-12-10T03:30:00.000Z");
    expect(isoToIst("2026-12-10T03:30:00.000Z")).toBe("2026-12-10T09:00");
  });

  it("marks the earlier stages skipped for a direct booking and points at the next step", () => {
    const s = stageProgress({ hasEnquiry: false, followedUp: false, hasQuotation: false, status: "confirmed", hasProforma: false, hasVoucher: false, hasVendor: false, hasVehicleAndDriver: false, balanceDue: 1000, vendorBalance: 0, settled: false });
    expect(s.slice(0, 4)).toEqual(["skipped", "skipped", "skipped", "done"]);
    expect(s[4]).toBe("current");
  });

  it("builds WhatsApp links with the Indian country code", () => {
    expect(whatsappLink("98765 43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
    expect(whatsappLink("+91 98765 43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
  });
});
