import { describe, expect, it } from "vitest";
import { airportPricesSchema, fleetSchema, slugify } from "@/modules/admin/fleet-schema";
import { permitsSchema } from "@/modules/admin/permits";

const M = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";

const vehicle = (patch: Record<string, unknown> = {}) => ({
  id: null, name: "12 Seater Tempo Traveller", category_id: C, seats: 12, availability: "available", is_ac: true, is_luxury: false,
  seating_layout: "", description: "", amenities: ["AC"], inclusions: [], exclusions: [], photos: [], plates: [], tax_percent: 0,
  round_trip: { id: null, per_km: null, min_km_per_day: null, driver_allowance_per_day: null, night_allowance: null },
  local: [], ...patch,
});
const issues = (schema: { safeParse: (x: unknown) => { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } } }, raw: unknown) => {
  const r = schema.safeParse(raw);
  return r.success ? [] : r.error!.issues.map((i) => [i.path.join("."), i.message]);
};

describe("Our vehicles form", () => {
  it("accepts a vehicle with prices for every kind of trip", () => {
    expect(issues(fleetSchema, vehicle({
      photos: [
        { id: null, url: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1/ttbooking/fleet/a.jpg", width: 1200, height: 800, view: "exterior", alt: "Front view" },
        { id: null, url: "/images/hero/tempo/tempo.webp", width: 1200, height: 800, view: "seats", alt: "Pushback seats" },
      ],
      plates: [{ id: null, registration_no: "KA 01 AB 1234", status: "active" }],
      round_trip: { id: null, per_km: 22, min_km_per_day: 300, driver_allowance_per_day: 400, night_allowance: 300 },
      local: [{ id: null, hours: 8, km: 80, price: 3500, extra_km_rate: 25, extra_hour_rate: 250 }],
    }))).toEqual([]);
  });

  it("names the missing details and flags numbers typed without a main price", () => {
    expect(issues(fleetSchema, vehicle({
      name: "", category_id: "", seats: null,
      round_trip: { id: null, per_km: null, min_km_per_day: 250, driver_allowance_per_day: null, night_allowance: null },
      local: [{ id: null, hours: 8, km: null, price: null, extra_km_rate: null, extra_hour_rate: null }],
    }))).toEqual([
      ["name", "Add the vehicle name"],
      ["category_id", "Choose the category"],
      ["seats", "Add the seats"],
      ["round_trip.per_km", "Add the rate per km, or clear this trip"],
      ["local.0.km", "Add the km"],
      ["local.0.price", "Add the price"],
    ]);
  });

  it("refuses photos from other websites and photos without a caption", () => {
    expect(issues(fleetSchema, vehicle({ photos: [{ id: null, url: "https://example.com/van.jpg", width: 10, height: 10, view: "other", alt: "Van" }] })))
      .toEqual([["photos.0.url", "Upload the photo again"]]);
    expect(issues(fleetSchema, vehicle({ photos: [{ id: null, url: "/images/van.jpg", width: 10, height: 10, view: "other", alt: "" }] })))
      .toEqual([["photos.0.alt", "Add a short caption"]]);
  });

  it("refuses the same number plate or hour package twice", () => {
    expect(issues(fleetSchema, vehicle({
      plates: [{ id: null, registration_no: "KA01AB1234", status: "active" }, { id: null, registration_no: " ka01ab1234", status: "active" }],
      local: [{ id: null, hours: 8, km: 80, price: 3500, extra_km_rate: null, extra_hour_rate: null }, { id: null, hours: 8, km: 80, price: 3600, extra_km_rate: null, extra_hour_rate: null }],
    }))).toEqual([["plates.1.registration_no", "Listed twice"], ["local.1.hours", "This package is listed twice"]]);
  });

  it("makes a web address from the name", () => {
    expect(slugify("12 Seater Tempo Traveller (AC)")).toBe("12-seater-tempo-traveller-ac");
    expect(slugify("  ")).toBe("vehicle");
  });
});

describe("Airport prices table", () => {
  const table = (ranges: (number | null)[], ...prices: (number | null)[][]) => ({
    airport_id: A, tax_percent: 5, ranges, rows: prices.map((p) => ({ model_id: M, prices: p })),
  });

  it("accepts km ranges with prices, blanks and all", () => {
    expect(issues(airportPricesSchema, table([100, 200], [1000, 2000], [null, 2500], [null, null]))).toEqual([]);
    // A range added and left empty is dropped on save
    expect(issues(airportPricesSchema, table([100, null], [1000, null]))).toEqual([]);
  });

  it("asks for the km of a range with prices, and refuses a range twice or a zero price", () => {
    expect(issues(airportPricesSchema, table([100, null, 100], [0, 1500, null]))).toEqual([
      ["ranges.1", "Add the km"],
      ["ranges.2", "This range is already there"],
      ["rows.0.prices.0", "Add the price, or leave it blank"],
    ]);
    expect(issues(airportPricesSchema, table([12.5], [900]))).toEqual([["ranges.0", "Whole km only"]]);
  });
});

describe("State permits list", () => {
  const row = (state_name: string, amount: number | null, keywords: string[] = []) => ({ id: null, state_name, amount, keywords });

  it("accepts one amount per state", () => {
    expect(issues(permitsSchema, { rows: [row("Kerala", 4000, ["Munnar"]), row("Tamil Nadu", 3000)] })).toEqual([]);
    expect(issues(permitsSchema, { rows: [] })).toEqual([]);
  });

  it("asks for the state and the amount, and refuses a state twice", () => {
    expect(issues(permitsSchema, { rows: [row("", 2000), row("Kerala", null), row("Kerala", 0)] })).toEqual([
      ["rows.0.state_name", "Choose the state"],
      ["rows.1.amount", "Add the amount"],
      ["rows.2.state_name", "This state is already listed"],
      ["rows.2.amount", "Add the amount"],
    ]);
  });
});
