import { describe, expect, it } from "vitest";
import { bookingRequestSchema, enquirySchema, indianMobile, journeySchema } from "@/modules/bookings/schemas";
import { decodeJourney, encodeJourney } from "@/modules/bookings/codec";
import { describeJourney, journeyWindow } from "@/modules/bookings/describe";
import { isoToISTLocal } from "@/lib/utils";

const inDays = (d: number, h = 9) => {
  const t = new Date(Date.now() + d * 86_400_000);
  return `${isoToISTLocal(t.toISOString()).slice(0, 10)}T${String(h).padStart(2, "0")}:00`;
};
const place = (label: string) => ({ label });

describe("journey validation", () => {
  it("accepts each trip type with its required fields", () => {
    expect(journeySchema.safeParse({ tripType: "round_trip", pickup: place("Koramangala"), destination: place("Mysuru"), pickupAt: inDays(5), returnAt: inDays(7) }).success).toBe(true);
    expect(journeySchema.safeParse({ tripType: "one_way", pickup: place("Koramangala"), destination: place("Chennai"), pickupAt: inDays(5) }).success).toBe(true);
    expect(journeySchema.safeParse({ tripType: "local", pickup: place("Indiranagar"), packageKey: "8-80", pickupAt: inDays(2) }).success).toBe(true);
    expect(journeySchema.safeParse({ tripType: "airport", direction: "drop", airportCode: "BLR", terminal: "Terminal 2", location: place("Whitefield"), pickupAt: inDays(2) }).success).toBe(true);
  });

  it("rejects missing fields per trip type", () => {
    const r = journeySchema.safeParse({ tripType: "round_trip", pickup: place("Koramangala"), destination: place("Mysuru"), pickupAt: inDays(5) });
    expect(r.success).toBe(false);
    const a = journeySchema.safeParse({ tripType: "airport", direction: "pickup", airportCode: "BLR", location: place("Whitefield"), pickupAt: inDays(2) });
    expect(a.success).toBe(false);
  });

  it("prevents return before pickup, past dates, and same pickup/destination", () => {
    const back = journeySchema.safeParse({ tripType: "round_trip", pickup: place("Koramangala"), destination: place("Mysuru"), pickupAt: inDays(5), returnAt: inDays(4) });
    expect(back.success).toBe(false);
    expect(back.error?.issues[0]?.path).toEqual(["returnAt"]);
    expect(journeySchema.safeParse({ tripType: "one_way", pickup: place("Koramangala"), destination: place("Mysuru"), pickupAt: inDays(-1) }).success).toBe(false);
    expect(journeySchema.safeParse({ tripType: "one_way", pickup: place("Mysuru"), destination: place("mysuru "), pickupAt: inDays(3) }).success).toBe(false);
    expect(journeySchema.safeParse({ tripType: "round_trip", pickup: place("A place"), destination: place("B place"), pickupAt: inDays(1), returnAt: inDays(40) }).success).toBe(false);
  });

  it("normalises Indian mobile numbers", () => {
    expect(indianMobile.parse("98765 43210")).toBe("+919876543210");
    expect(indianMobile.parse("+91-9876543210")).toBe("+919876543210");
    expect(indianMobile.parse("09876543210")).toBe("+919876543210");
    expect(indianMobile.safeParse("1234567890").success).toBe(false);
    expect(indianMobile.safeParse("98765").success).toBe(false);
  });

  it("rejects unknown keys (mass assignment) and client prices", () => {
    const base = { idempotencyKey: crypto.randomUUID(), modelSlug: "17-seater-tempo-traveller", contactEmail: "a@b.co", consent: true };
    expect(bookingRequestSchema.safeParse(base).success).toBe(true);
    expect(bookingRequestSchema.safeParse({ ...base, total: 1 }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...base, consent: false }).success).toBe(false);
    const enq = enquirySchema.safeParse({ idempotencyKey: crypto.randomUUID(), journey: { tripType: "local", pickup: place("Indiranagar"), packageKey: "8-80", pickupAt: inDays(2) }, fullName: "Asha R", phone: "9876543210", email: "x@y.in", pickupAddress: "12 MG Road", status: "confirmed" });
    expect(enq.success).toBe(false);
  });

  it("round-trips the journey codec and describes/windows journeys", () => {
    const j = journeySchema.parse({ tripType: "round_trip", pickup: place("Koramangala, Bengaluru"), destination: place("Coorg (Madikeri)"), pickupAt: inDays(5), returnAt: inDays(7, 20) });
    expect(journeySchema.parse(decodeJourney(encodeJourney(j)))).toEqual(j);
    expect(decodeJourney("%%%not-base64")).toBeNull();
    expect(describeJourney(j)[0]).toEqual(["Trip", "Outstation Trip"]);
    const w = journeyWindow(j);
    expect(new Date(w.end).getTime()).toBeGreaterThan(new Date(w.start).getTime());
  });
});
