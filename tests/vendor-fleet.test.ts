import { describe, expect, it } from "vitest";
import { emptyFleetItem, fleetFromRows, priceLines, tripsPriced, type FleetItem } from "@/modules/crm/vendor-fleet";
import { rateRows, vendorSchema } from "@/modules/crm/vendor-schema";

const M1 = "11111111-1111-4111-8111-111111111111";
const M2 = "22222222-2222-4222-8222-222222222222";
const PHOTO = "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1/ttbooking/vendors/abc.jpg";

/** What the vendor form sends for one card (without the client-only key). */
function card(patch: Partial<FleetItem> = {}) {
  const { key: _key, ...rest } = { ...emptyFleetItem("k", M1), ...patch };
  void _key;
  return rest;
}
const vendor = (fleet: ReturnType<typeof card>[]) => ({
  id: null, name: "Sample Travels", contact_person: "", phone: "", whatsapp: "", email: "", city: "", address: "",
  gstin: "", pan: "", bank_details: "", upi_id: "", is_active: true, notes: "", fleet,
});
const issues = (raw: unknown) => {
  const r = vendorSchema.safeParse(raw);
  return r.success ? [] : r.error.issues.map((i) => [i.path.join("."), i.message]);
};

describe("vendor vehicle cards", () => {
  it("saves one card with prices for several trips as one rate row per trip", () => {
    const r = vendorSchema.safeParse(vendor([card({
      vehicles: [{ id: null, registration_no: "ka 01 ab 1234", status: "active" }],
      cover: PHOTO, photos: [PHOTO],
      round_trip: { id: null, per_km: 22, min_km_per_day: null, driver_allowance_per_day: 300, night_allowance: null },
      local: [{ id: null, package_hours: 8, package_km: 80, package_price: 3500, extra_km_rate: 25, extra_hour_rate: 250 }],
      airport: { id: null, airport_price: 1800, airport_included_km: 40, extra_km_rate: null },
    })]));
    expect(r.success).toBe(true);
    const rows = rateRows(r.data!.fleet).map((x) => x.row);
    expect(rows.map((x) => x.trip_type)).toEqual(["round_trip", "local", "airport"]);
    expect(rows[0]).toMatchObject({ model_id: M1, per_km: 22, min_km_per_day: 0, driver_allowance_per_day: 300, night_allowance: 0 });
    expect(rows[1]).toMatchObject({ package_hours: 8, package_km: 80, package_price: 3500, package_label: "8 hrs / 80 km", extra_hour_rate: 250 });
    expect(rows[2]).toMatchObject({ airport_price: 1800, airport_included_km: 40 });
  });

  it("treats a blank trip as not offered, and empty package rows as nothing", () => {
    const r = vendorSchema.safeParse(vendor([card({ local: [{ id: null, package_hours: null, package_km: null, package_price: null, extra_km_rate: null, extra_hour_rate: null }] })]));
    expect(r.success).toBe(true);
    expect(rateRows(r.data!.fleet)).toEqual([]);
  });

  it("flags numbers typed for a trip without its main price, instead of dropping them", () => {
    expect(issues(vendor([card({
      round_trip: { id: null, per_km: null, min_km_per_day: null, driver_allowance_per_day: 300, night_allowance: null },
      airport: { id: null, airport_price: null, airport_included_km: 30, extra_km_rate: null },
      local: [{ id: null, package_hours: 8, package_km: null, package_price: null, extra_km_rate: null, extra_hour_rate: null }],
    })]))).toEqual([
      ["fleet.0.round_trip.per_km", "Add the rate per km, or clear this trip"],
      ["fleet.0.local.0.package_km", "Add the km"],
      ["fleet.0.local.0.package_price", "Add the price"],
      ["fleet.0.airport.airport_price", "Add the transfer price, or clear this trip"],
    ]);
  });

  it("asks for the vehicle type and names every bad field in one pass", () => {
    expect(issues({ ...vendor([card({ model_id: "", vehicles: [{ id: null, registration_no: "", status: "active" }] })]), name: "" })).toEqual([
      ["name", "Add the vendor's name"],
      ["fleet.0.model_id", "Choose the vehicle type"],
      ["fleet.0.vehicles.0.registration_no", "Add the number plate"],
    ]);
  });

  it("refuses the same vehicle type or number plate twice", () => {
    const plate = { id: null, registration_no: "KA01AB1234", status: "active" as const };
    expect(issues(vendor([card({ vehicles: [plate] }), card({ vehicles: [{ ...plate, registration_no: "ka01ab1234 " }] })]))).toEqual([
      ["fleet.1.model_id", "This vehicle type is already listed above"],
      ["fleet.1.vehicles.0.registration_no", "Listed twice"],
    ]);
    expect(issues(vendor([card(), card({ model_id: M2 })]))).toEqual([]);
  });

  it("only accepts photos uploaded to Cloudinary", () => {
    expect(issues(vendor([card({ cover: "https://example.com/van.jpg" })]))).toEqual([["fleet.0.cover", "Upload the photo again"]]);
  });
});

describe("reading a vendor back into cards", () => {
  const vehicles = [{ id: "v1", registration_no: "KA01AB1234", model_id: M2, status: "active" as const, usedOnTrips: true }];
  const rates = [
    { id: "r1", model_id: M2, trip_type: "round_trip", per_km: "22.00", min_km_per_day: 0, driver_allowance_per_day: "300.00", night_allowance: 0 },
    { id: "r2", model_id: M2, trip_type: "local", package_hours: 12, package_km: 120, package_price: "4500.00" },
    { id: "r3", model_id: M2, trip_type: "local", package_hours: 8, package_km: 80, package_price: "3500.00" },
    { id: "r4", model_id: M1, trip_type: "airport", airport_price: "1800.00", airport_included_km: 0 },
  ];
  const fleet = fleetFromRows({ modelOrder: [M1, M2], vehicles, rates, photos: [{ model_id: M2, cover_url: PHOTO, photos: [PHOTO, 5] }] });

  it("groups plates, prices and photos by vehicle type in the site's order", () => {
    expect(fleet.map((x) => x.model_id)).toEqual([M1, M2]);
    const second = fleet[1]!;
    expect(second.vehicles).toEqual([{ id: "v1", registration_no: "KA01AB1234", status: "active", usedOnTrips: true }]);
    expect(second.round_trip).toEqual({ id: "r1", per_km: 22, min_km_per_day: null, driver_allowance_per_day: 300, night_allowance: null });
    expect(second.local.map((p) => p.package_hours)).toEqual([8, 12]);
    expect(second).toMatchObject({ cover: PHOTO, photos: [PHOTO] });
    expect(fleet[0]!.airport).toMatchObject({ id: "r4", airport_price: 1800, airport_included_km: null });
  });

  it("sums up each card in short lines", () => {
    expect(priceLines(fleet[1]!)).toEqual(["Outstation ₹22/km", "2 local packages"]);
    expect(priceLines(fleet[0]!)).toEqual(["Airport ₹1,800"]);
    expect(tripsPriced(fleet[1]!)).toBe(2);
  });
});
