import { describe, expect, it } from "vitest";
import { calculateFare, packageChoices, pickEffective, startingPrice, tripDays, type PricingData } from "@/modules/fares/engine";
import type { Journey } from "@/modules/bookings/schemas";

const M = "model-17";
const base = { is_active: true, effective_from: "2026-01-01", effective_to: null };

const pricing = (): PricingData => ({
  fareRules: [
    { ...base, id: "rt", model_id: M, trip_type: "round_trip", per_km: 25, min_km_per_day: 250, min_km_one_way: 0,
      driver_allowance_per_day: 400, night_allowance: 300, extra_km_rate: 25, extra_hour_rate: 250, tax_percent: 5 },
    { ...base, id: "rt-2027", model_id: M, trip_type: "round_trip", per_km: 30, min_km_per_day: 250, min_km_one_way: 0,
      driver_allowance_per_day: 400, night_allowance: 300, extra_km_rate: 30, extra_hour_rate: 250, tax_percent: 5,
      effective_from: "2027-04-01" },
    { ...base, id: "ow", model_id: M, trip_type: "one_way", per_km: 28, min_km_per_day: 0, min_km_one_way: 300,
      driver_allowance_per_day: 400, night_allowance: 0, extra_km_rate: 28, extra_hour_rate: null, tax_percent: 5 },
  ],
  routeFares: [
    { ...base, id: "mys", model_id: M, origin: "Bangalore", destination: "Mysore", destination_aliases: ["mysuru"],
      distance_km: 145, duration_text: "3 hrs", distance_verified: true, one_way_fare: 6500, permit_charge: 0,
      toll_included: false, tax_percent: 5 },
    { ...base, id: "che", model_id: M, origin: "Bangalore", destination: "Chennai", destination_aliases: [],
      distance_km: 345, duration_text: null, distance_verified: true, one_way_fare: null, permit_charge: 1500,
      toll_included: false, tax_percent: 5 },
  ],
  localPackages: [
    { ...base, id: "lp8", model_id: M, label: "8 hrs / 80 km", hours: 8, km: 80, price: 5500, extra_km_rate: 30,
      extra_hour_rate: 300, tax_percent: 5 },
  ],
  airportFares: [
    { ...base, id: "ap", model_id: M, airport_code: "BLR", direction: "drop", price: 4700, included_km: 50,
      extra_km_rate: 30, tax_percent: 5 },
  ],
  permits: [],
  discounts: [
    { id: "c10", name: "Welcome 10%", code: "WELCOME10", kind: "percent", value: 10, max_discount: 1000, min_fare: 0,
      trip_types: [], model_ids: [], auto_apply: false, starts_at: null, ends_at: null, usage_limit: null,
      used_count: 0, is_active: true },
    { id: "used", name: "Gone", code: "GONE", kind: "flat", value: 500, max_discount: null, min_fare: 0,
      trip_types: [], model_ids: [], auto_apply: false, starts_at: null, ends_at: null, usage_limit: 1,
      used_count: 1, is_active: true },
  ],
});

const place = (label: string) => ({ label });
const rt = (dest: string, pickupAt = "2026-12-10T06:00", returnAt = "2026-12-12T20:00"): Journey => ({
  tripType: "round_trip", pickup: place("Koramangala, Bengaluru"), destination: place(dest), pickupAt, returnAt,
});

describe("fare engine", () => {
  it("prices a round trip using minimum km/day when actual distance is lower", () => {
    const r = calculateFare({ journey: rt("Mysore Palace, Mysuru"), modelId: M, pricing: pricing(), distanceKm: null });
    expect(r.kind).toBe("priced");
    if (r.kind !== "priced") return;
    // 3 days × 250 km = 750 km (> 290 actual) × 25 = 18750; driver 3 × 400; night 2 × 300
    expect(r.lines.map((l) => l.amount)).toEqual([18750, 1200, 600]);
    expect(r.subtotal).toBe(20550);
    expect(r.tax).toBe(1028);
    expect(r.total).toBe(21578);
    expect(r.includedKm).toBe(750);
    expect(r.ruleRefs).toMatchObject({ fareRuleId: "rt", routeFareId: "mys" });
  });

  it("charges actual distance when it exceeds the minimum and adds interstate permit", () => {
    const r = calculateFare({ journey: rt("Chennai", "2026-12-10T06:00", "2026-12-10T23:00"), modelId: M, pricing: pricing(), distanceKm: null });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.lines[0]!.amount).toBe(345 * 2 * 25);
    expect(r.lines.find((l) => l.label === "Interstate permit")?.amount).toBe(1500);
    expect(r.lines.some((l) => l.label.includes("night"))).toBe(false);
  });

  it("uses the rule effective on the trip date (future rate changes don't affect earlier trips)", () => {
    const r = calculateFare({ journey: rt("Chennai", "2027-05-01T06:00", "2027-05-01T22:00"), modelId: M, pricing: pricing(), distanceKm: null });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.ruleRefs.fareRuleId).toBe("rt-2027");
    expect(r.lines[0]!.amount).toBe(345 * 2 * 30);
  });

  it("uses the fixed one-way route fare when configured", () => {
    const j: Journey = { tripType: "one_way", pickup: place("Hebbal"), destination: place("Mysuru"), pickupAt: "2026-12-10T06:00" };
    const r = calculateFare({ journey: j, modelId: M, pricing: pricing(), distanceKm: null });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.subtotal).toBe(6500);
  });

  it("returns a custom quote when distance is unknown", () => {
    const j: Journey = { tripType: "one_way", pickup: place("Hebbal"), destination: place("Hampi"), pickupAt: "2026-12-10T06:00" };
    expect(calculateFare({ journey: j, modelId: M, pricing: pricing(), distanceKm: null }).kind).toBe("quote");
    const priced = calculateFare({ journey: j, modelId: M, pricing: pricing(), distanceKm: 340 });
    if (priced.kind !== "priced") throw new Error("expected priced");
    expect(priced.lines[0]!.amount).toBe(340 * 28);
  });

  it("returns a custom quote when no tariff is published for the model", () => {
    expect(calculateFare({ journey: rt("Mysore"), modelId: "other", pricing: pricing(), distanceKm: 145 }).kind).toBe("quote");
  });

  it("prices local packages and airport transfers", () => {
    const local = calculateFare({
      journey: { tripType: "local", pickup: place("Indiranagar"), packageKey: "8-80", pickupAt: "2026-12-10T09:00" },
      modelId: M, pricing: pricing(), distanceKm: null,
    });
    expect(local.kind === "priced" && local.total).toBe(5775);
    const airport = calculateFare({
      journey: { tripType: "airport", direction: "drop", airportCode: "BLR", terminal: "Terminal 2", location: place("Whitefield"), pickupAt: "2026-12-10T04:00" },
      modelId: M, pricing: pricing(), distanceKm: null,
    });
    expect(airport.kind === "priced" && airport.total).toBe(4935);
    const pickup = calculateFare({
      journey: { tripType: "airport", direction: "pickup", airportCode: "BLR", terminal: "Terminal 1", location: place("Whitefield"), pickupAt: "2026-12-10T04:00" },
      modelId: M, pricing: pricing(), distanceKm: null,
    });
    expect(pickup.kind).toBe("quote");
  });

  it("applies valid coupons with caps and reports invalid ones", () => {
    const ok = calculateFare({ journey: rt("Mysore"), modelId: M, pricing: pricing(), distanceKm: null, couponCode: "welcome10" });
    if (ok.kind !== "priced") throw new Error("expected priced");
    expect(ok.discount).toMatchObject({ id: "c10", amount: 1000 });
    expect(ok.total).toBe(ok.subtotal - 1000 + ok.tax);
    const bad = calculateFare({ journey: rt("Mysore"), modelId: M, pricing: pricing(), distanceKm: null, couponCode: "NOPE" });
    expect(bad.couponError).toBe("Invalid coupon code");
    const exhausted = calculateFare({ journey: rt("Mysore"), modelId: M, pricing: pricing(), distanceKm: null, couponCode: "GONE" });
    expect(exhausted.couponError).toMatch(/not applicable/);
  });

  it("never returns a zero fare", () => {
    const p = pricing();
    p.localPackages[0]!.price = 0;
    const r = calculateFare({
      journey: { tripType: "local", pickup: place("Indiranagar"), packageKey: "8-80", pickupAt: "2026-12-10T09:00" },
      modelId: M, pricing: p, distanceKm: null,
    });
    expect(r.kind).toBe("quote");
  });

  it("helpers", () => {
    expect(tripDays("2026-12-10T23:00", "2026-12-11T01:00")).toBe(2);
    expect(tripDays("2026-12-10T06:00", "2026-12-10T22:00")).toBe(1);
    expect(pickEffective([{ id: "x", is_active: false, effective_from: "2020-01-01", effective_to: null }], "2026-01-01")).toBeUndefined();
    expect(startingPrice(M, pricing(), "2026-12-01")).toMatchObject({ perKm: 25, localFrom: { price: 5500 } });
    expect(startingPrice("none", pricing(), "2026-12-01")).toMatchObject({ perKm: null, localFrom: null });
  });
});

describe("local packages offered in the booking forms", () => {
  const row = (hours: number, km: number, extra: Partial<{ is_active: boolean; effective_to: string | null }> = {}) => ({ hours, km, is_active: true, effective_to: null, ...extra });

  it("lists each hours and km pair once, shortest first", () => {
    const rows = [row(8, 80), row(4, 40), row(8, 80), row(12, 120), row(4, 40), row(8, 100)];
    expect(packageChoices(rows, "2026-12-10")).toEqual([
      { label: "4 hrs / 40 km", hours: 4, km: 40 },
      { label: "8 hrs / 80 km", hours: 8, km: 80 },
      { label: "8 hrs / 100 km", hours: 8, km: 100 },
      { label: "12 hrs / 120 km", hours: 12, km: 120 },
    ]);
  });

  it("leaves out packages that are switched off or whose price has ended", () => {
    const rows = [row(4, 40, { is_active: false }), row(6, 60, { effective_to: "2026-12-09" }), row(10, 100, { effective_to: "2026-12-10" })];
    expect(packageChoices(rows, "2026-12-10")).toEqual([{ label: "10 hrs / 100 km", hours: 10, km: 100 }]);
  });

  it("says hr for a one-hour package", () => {
    expect(packageChoices([row(1, 10)], "2026-12-10")[0]?.label).toBe("1 hr / 10 km");
  });
});
