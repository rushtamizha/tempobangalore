import { describe, expect, it } from "vitest";
import { calculateFare, packageChoices, pickAirportRange, pickEffective, startingPrice, tripDays, vehicleCover, type AirportFare, type PricingData } from "@/modules/fares/engine";
import type { Journey } from "@/modules/bookings/schemas";

const M = "model-17";
const base = { is_active: true, effective_from: "2026-01-01", effective_to: null };

const pricing = (): PricingData => ({
  fareRules: [
    { ...base, id: "rt", model_id: M, trip_type: "round_trip", per_km: 25, min_km_per_day: 250,
      driver_allowance_per_day: 400, night_allowance: 300, extra_km_rate: 25, extra_hour_rate: 250, tax_percent: 5 },
    { ...base, id: "rt-2027", model_id: M, trip_type: "round_trip", per_km: 30, min_km_per_day: 250,
      driver_allowance_per_day: 400, night_allowance: 300, extra_km_rate: 30, extra_hour_rate: 250, tax_percent: 5,
      effective_from: "2027-04-01" },
  ],
  routeFares: [
    { ...base, id: "mys", model_id: M, origin: "Bangalore", destination: "Mysore", destination_aliases: ["mysuru"],
      distance_km: 145, duration_text: "3 hrs", distance_verified: true, permit_charge: 0 },
    { ...base, id: "che", model_id: M, origin: "Bangalore", destination: "Chennai", destination_aliases: [],
      distance_km: 345, duration_text: null, distance_verified: true, permit_charge: 1500 },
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
  const chennai = (over: Partial<Parameters<typeof calculateFare>[0]> = {}) =>
    calculateFare({ journey: rt("Chennai", "2026-12-10T06:00", "2026-12-11T20:00"), modelId: M, pricing: pricing(), distanceKm: 341, ...over });

  it("charges the road to the destination and back at the rate per km", () => {
    const p = pricing();
    Object.assign(p.fareRules[0]!, { per_km: 40, min_km_per_day: 250, tax_percent: 0 });
    p.routeFares[1]!.permit_charge = 0;
    const r = chennai({ pricing: p });
    if (r.kind !== "priced") throw new Error("expected priced");
    // 341 km from Bangalore to Chennai at ₹40 a km, both ways
    expect(r.lines).toEqual([{ label: "Outstation fare", formula: "At ₹40 a km, to your destination and back", amount: 341 * 2 * 40 }]);
    expect(r.total).toBe(27280);
    expect(r.distanceKm).toBe(341);
  });

  it("shows the rate and the least the trip can cost when the road distance is unknown", () => {
    // Two days with a 250 km daily minimum: at least 500 km at ₹25, plus 5% GST
    const r = calculateFare({ journey: rt("Kotagiri", "2026-12-10T06:00", "2026-12-11T20:00"), modelId: M, pricing: pricing(), distanceKm: null });
    expect(r).toMatchObject({ kind: "quote", reason: "We need to confirm the road distance for this trip", rate: { perKm: 25, minimumKm: 500, minimumTotal: 13_125, taxPercent: 5 } });
  });

  it("gives only the rate when the vehicle has no daily minimum", () => {
    const p = pricing();
    Object.assign(p.fareRules[0]!, { min_km_per_day: 0 });
    const r = calculateFare({ journey: rt("Kotagiri"), modelId: M, pricing: p, distanceKm: null });
    expect(r).toMatchObject({ kind: "quote", rate: { perKm: 25, minimumKm: null, minimumTotal: null } });
  });

  it("never shows the customer the doubled distance", () => {
    const r = chennai();
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(JSON.stringify([r.lines, r.notes, r.inclusions, r.exclusions])).not.toContain("682");
  });

  it("leaves driver bata, night allowance, toll and parking out of the fare and lists them", () => {
    const extras = { baseInclusions: ["Driver bata (as per fare)", "Fuel"], baseExclusions: ["Toll charges", "Parking fees", "State permit (unless stated)", "Driver night allowance (unless stated)", "Meals"] };
    // Mysore is in Karnataka: no permit, so the permit stays on the list
    const r = calculateFare({ journey: rt("Mysore"), modelId: M, pricing: pricing(), distanceKm: 145, ...extras });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.lines).toHaveLength(1);
    expect(r.inclusions).toEqual(["Fuel"]);
    expect(r.exclusions).toEqual(["Driver bata (₹400 a day)", "Driver night allowance (₹300 a night)", "Toll charges", "Parking fees", "State permit", "Meals"]);
    // The Chennai route has a permit saved on it: it goes in the fare and off the list
    const c = chennai(extras);
    if (c.kind !== "priced") throw new Error("expected priced");
    expect(c.lines.map((l) => [l.label, l.amount])).toEqual([["Outstation fare", 341 * 2 * 25], ["State permit", 1500]]);
    expect(c.exclusions).toEqual(["Driver bata (₹400 a day)", "Driver night allowance (₹300 a night)", "Toll charges", "Parking fees", "Meals"]);
  });

  it("adds the permit of the state the trip ends in", () => {
    const p = pricing();
    p.permits = [
      { id: "kl", model_id: null, state_name: "Kerala", keywords: ["Munnar", "Alleppey"], amount: 4000, is_active: true },
      { id: "kl-17", model_id: M, state_name: "Kerala", keywords: [], amount: 4500, is_active: false },
      { id: "tn", model_id: null, state_name: "Tamil Nadu", keywords: ["Ooty"], amount: 3000, is_active: true },
    ];
    const to = (dest: string, over: Partial<Parameters<typeof calculateFare>[0]> = {}) => {
      const r = calculateFare({ journey: rt(dest), modelId: M, pricing: p, distanceKm: 500, ...over });
      if (r.kind !== "priced") throw new Error("expected priced");
      return r;
    };
    // The state's name in the place found by the search, or one of the places typed for it
    expect(to("Kochi, Kerala, India").lines.at(-1)).toEqual({ label: "Kerala permit", formula: "For the vehicle to enter the state", amount: 4000 });
    expect(to("Munnar").lines.at(-1)?.amount).toBe(4000);
    expect(to("Ooty, Tamil Nadu").lines.at(-1)?.label).toBe("Tamil Nadu permit");
    // GST is on the permit too, as on the rest of the fare
    expect(to("Kochi, Kerala, India").tax).toBe(Math.round((500 * 2 * 25 + 4000) * 0.05));
    expect(to("Kochi, Kerala, India").exclusions).not.toContain("State permit");
    // A trip within Karnataka has none, and neither does the cost of a vendor or driver
    expect(to("Hampi, Karnataka").lines).toHaveLength(1);
    // A place named in the destination's state goes by the state: Ooty Road in Mysuru is in Karnataka
    expect(to("Ooty Road, Mysuru, Karnataka").lines).toHaveLength(1);
    expect(to("Kochi, Kerala, India", { allowances: "included" }).lines.map((l) => l.label)).not.toContain("Kerala permit");
    // A vehicle's own amount wins over the one for every vehicle, once it is switched on
    p.permits[1]!.is_active = true;
    expect(to("Kochi, Kerala, India").lines.at(-1)?.amount).toBe(4500);
  });

  it("lists GST as extra only when it isn't in the total", () => {
    const base = { baseExclusions: ["GST (if applicable)", "Meals"] };
    const untaxed = pricing();
    untaxed.fareRules[0]!.tax_percent = 0;
    const [added, left] = [chennai(base), chennai({ ...base, pricing: untaxed })];
    expect(added.kind === "priced" && added.exclusions).not.toContain("GST (if applicable)");
    expect(left.kind === "priced" && left.exclusions).toContain("GST (if applicable)");
  });

  it("counts the allowances when comparing what vendors and drivers charge us", () => {
    const r = chennai({ allowances: "included" });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.lines.map((l) => [l.label, l.amount])).toEqual([["Outstation fare", 341 * 2 * 25], ["Driver allowance", 800], ["Driver night allowance", 300]]);
  });

  it("uses the minimum km a day when the trip is shorter than that", () => {
    const r = calculateFare({ journey: rt("Mysore Palace, Mysuru"), modelId: M, pricing: pricing(), distanceKm: null });
    if (r.kind !== "priced") throw new Error("expected priced");
    // 3 days × 250 km = 750 km (290 km by road both ways) × 25
    expect(r.lines).toEqual([{ label: "Outstation fare", formula: "Minimum 250 km a day for 3 days, at ₹25 a km", amount: 18750 }]);
    expect(r.tax).toBe(938);
    expect(r.total).toBe(19688);
    expect(r.includedKm).toBe(750);
    expect(r.ruleRefs).toMatchObject({ fareRuleId: "rt", routeFareId: "mys" });
  });

  it("says so when the distance is approximate, but not for a distance the team has checked", () => {
    const note = "Distance measured from the centre of Bengaluru.";
    const about = chennai({ distanceNote: note });
    const checked = chennai({ distanceKm: null, distanceNote: note });
    expect(about.kind === "priced" && about.notes).toContain(note);
    expect(checked.kind === "priced" && checked.distanceKm).toBe(345);
    expect(checked.kind === "priced" && checked.notes).not.toContain(note);
  });

  it("uses the rule effective on the trip date (future rate changes don't affect earlier trips)", () => {
    const r = calculateFare({ journey: rt("Chennai", "2027-05-01T06:00", "2027-05-01T22:00"), modelId: M, pricing: pricing(), distanceKm: null });
    if (r.kind !== "priced") throw new Error("expected priced");
    expect(r.ruleRefs.fareRuleId).toBe("rt-2027");
    expect(r.lines[0]!.amount).toBe(345 * 2 * 30);
  });

  it("prices an old one-way enquiry like any outstation trip", () => {
    const j: Journey = { tripType: "one_way", pickup: place("Hebbal"), destination: place("Hampi"), pickupAt: "2026-12-10T06:00" };
    const priced = calculateFare({ journey: j, modelId: M, pricing: pricing(), distanceKm: 340 });
    if (priced.kind !== "priced") throw new Error("expected priced");
    expect(priced.subtotal).toBe(340 * 2 * 25);
  });

  it("returns a custom quote when distance is unknown", () => {
    const r = calculateFare({ journey: rt("Hampi"), modelId: M, pricing: pricing(), distanceKm: null });
    expect(r).toMatchObject({ kind: "quote", reason: "We need to confirm the road distance for this trip" });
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

  describe("airport transfers by km range", () => {
    const range = (included_km: number, price: number, extra: number | null = null): AirportFare[] => (["pickup", "drop"] as const).map((direction) => ({
      ...base, id: `ap-${included_km}-${direction}`, model_id: M, airport_code: "BLR", direction, price, included_km, extra_km_rate: extra, tax_percent: 5,
    }));
    const ranged = (...rows: AirportFare[][]) => ({ ...pricing(), airportFares: rows.flat() });
    const trip = (km: number | null, p = ranged(range(100, 1000), range(200, 2000)), direction: "pickup" | "drop" = "pickup") => calculateFare({
      journey: { tripType: "airport", direction, airportCode: "BLR", terminal: "Terminal 1", location: place("Koramangala, Bengaluru"), pickupAt: "2026-12-10T04:00" },
      modelId: M, pricing: p, distanceKm: km,
    });

    it("charges the first range the road distance fits", () => {
      const near = trip(38);
      if (near.kind !== "priced") throw new Error("expected priced");
      expect(near.lines).toEqual([{ label: "Airport pickup transfer", formula: "38 km by road, the price for up to 100 km", amount: 1000 }]);
      expect(near.total).toBe(1050);
      expect(near.airportKm).toBe(38);
      expect(near.distanceKm).toBeNull();
      expect(near.notes).toContain("The price covers the road between the airport and your drop place.");
      const total = (r: ReturnType<typeof calculateFare>) => (r.kind === "priced" ? r.total : null);
      expect(total(trip(100))).toBe(1050);
      expect(total(trip(101))).toBe(2100);
      expect(total(trip(150, undefined, "drop"))).toBe(2100);
    });

    it("quotes past the last range, unless that range has a rate per extra km", () => {
      expect(trip(250)).toMatchObject({ kind: "quote", reason: "Trips over 200 km from the airport are priced by our team" });
      const r = trip(250, ranged(range(100, 1000), range(200, 2000, 15)));
      if (r.kind !== "priced") throw new Error("expected priced");
      expect(r.lines.map((l) => [l.label, l.amount])).toEqual([["Airport pickup transfer", 2000], ["Extra km", 750]]);
    });

    it("needs the distance when there is more than one range", () => {
      expect(trip(null)).toMatchObject({ kind: "quote", reason: "We confirm the airport transfer price once we know how far your place is from the airport" });
      // One price with no km limit is the same for any distance
      const flat = trip(null, ranged(range(0, 1800)));
      expect(flat.kind === "priced" && flat.total).toBe(1890);
      expect(trip(320, ranged(range(0, 1800))).kind).toBe("priced");
    });

    it("keeps the latest price when a range was saved twice", () => {
      const older = range(100, 900).map((r) => ({ ...r, id: `${r.id}-old`, effective_from: "2025-01-01" }));
      const picked = pickAirportRange([...range(100, 1000), ...older].filter((r) => r.direction === "pickup"), 60);
      expect(picked && "fare" in picked && picked.fare.price).toBe(1000);
    });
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

describe("what a vehicle's page lists as covered", () => {
  it("never lists driver allowance or the base fare as included, however they are typed, and keeps the rest", () => {
    const cover = vehicleCover({
      inclusions: ["Driver", "Fuel", "Base Fare", "Driver Allowance (as per fare)"],
      exclusions: ["Toll Charges", "Parking Fees", "State Permit Charges", "GST (if applicable)"],
    });
    // "Base Fare" is the fare itself, not something it covers.
    expect(cover.included).toEqual(["Driver", "Fuel"]);
    expect(cover.extra).toEqual(["Driver bata on outstation trips", "Toll Charges", "Parking Fees", "State Permit Charges", "GST (if applicable)"]);
  });

  it("names every trip cost when the vehicle's own list leaves one out", () => {
    expect(vehicleCover({ inclusions: ["Fuel", "Toll"], exclusions: ["Driver bata", "Interstate permit"] })).toEqual({
      included: ["Fuel"], extra: ["Driver bata on outstation trips", "Interstate permit", "Toll charges", "Parking fees"],
    });
  });
});
