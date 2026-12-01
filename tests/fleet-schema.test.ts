import { describe, expect, it } from "vitest";
import { airportPricesSchema, fleetSchema, slugify } from "@/modules/admin/fleet-schema";

const M = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";

const vehicle = (patch: Record<string, unknown> = {}) => ({
  id: null, name: "12 Seater Tempo Traveller", category_id: C, seats: 12, availability: "available", is_ac: true, is_luxury: false,
  seating_layout: "", description: "", amenities: ["AC"], inclusions: [], exclusions: [], photos: [], plates: [], tax_percent: 0,
  round_trip: { id: null, per_km: null, min_km_per_day: null, driver_allowance_per_day: null, night_allowance: null },
  one_way: { id: null, per_km: null, min_km_one_way: null, driver_allowance_per_day: null, extra_km_rate: null },
  local: [], airports: [], ...patch,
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
      airports: [{ airport_id: A, pickup_id: null, pickup: 1800, drop_id: null, drop: 1700, included_km: 40, extra_km_rate: 22 }],
    }))).toEqual([]);
  });

  it("names the missing details and flags numbers typed without a main price", () => {
    expect(issues(fleetSchema, vehicle({
      name: "", category_id: "", seats: null,
      one_way: { id: null, per_km: null, min_km_one_way: 100, driver_allowance_per_day: null, extra_km_rate: null },
      local: [{ id: null, hours: 8, km: null, price: null, extra_km_rate: null, extra_hour_rate: null }],
      airports: [{ airport_id: A, pickup_id: null, pickup: null, drop_id: null, drop: 0, included_km: 30, extra_km_rate: null }],
    }))).toEqual([
      ["name", "Add the vehicle name"],
      ["category_id", "Choose the category"],
      ["seats", "Add the seats"],
      ["one_way.per_km", "Add the rate per km, or clear this trip"],
      ["local.0.km", "Add the km"],
      ["local.0.price", "Add the price"],
      ["airports.0.drop", "Add the price, or leave it blank"],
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

describe("Airport pricing table", () => {
  const row = (patch: Record<string, unknown> = {}) => ({ model_id: M, pickup_id: null, pickup: null, drop_id: null, drop: null, included_km: null, extra_km_rate: null, ...patch });

  it("accepts blank rows and priced rows", () => {
    expect(issues(airportPricesSchema, { airport_id: A, tax_percent: 0, rows: [row(), row({ pickup: 1800, drop: 1700, included_km: 40 })] })).toEqual([]);
  });

  it("flags a zero price, and km typed without any price", () => {
    expect(issues(airportPricesSchema, { airport_id: A, tax_percent: 5, rows: [row({ pickup: 0 }), row({ extra_km_rate: 20 })] })).toEqual([
      ["rows.0.pickup", "Add the price, or leave it blank"],
      ["rows.1.pickup", "Add a price, or clear this row"],
    ]);
  });
});
