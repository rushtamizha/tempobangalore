import { describe, expect, it } from "vitest";
import { driverSchema } from "@/modules/crm/driver-schema";
import { blankPrices, pricesFromRows } from "@/modules/crm/vendor-fleet";
import { priceRows } from "@/modules/crm/vendor-schema";

const base = { id: null, full_name: "Ravi Kumar", phone: "9876543210", license_no: "", vendor_id: null, is_active: true, notes: "", vehicles: [] };
const model = "4f1c2b8e-0000-4000-8000-000000000001";
const car = (registration_no: string, model_id = model) => ({ id: null, model_id, registration_no, status: "active" as const });
const paths = (raw: unknown) => {
  const r = driverSchema.safeParse(raw);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("driver form with vehicles", () => {
  it("saves a driver with no vehicle, or with one", () => {
    expect(paths(base)).toEqual([]);
    expect(paths({ ...base, vehicles: [car("KA 01 AB 1234")] })).toEqual([]);
  });

  it("flags a number plate listed twice, however it is typed", () => {
    expect(paths({ ...base, vehicles: [car("KA 01 AB 1234"), car(" ka 01  ab 1234")] })).toEqual(["vehicles.1.registration_no: Listed twice"]);
  });

  it("asks for the vehicle type and the number plate", () => {
    expect(paths({ ...base, vehicles: [car("KA", "")] })).toEqual([
      "vehicles.0.model_id: Choose the vehicle type",
      "vehicles.0.registration_no: Add the number plate",
    ]);
  });
});

describe("an own driver's prices for their vehicle", () => {
  const priced = {
    ...car("KA 01 AB 1234"),
    round_trip: { id: null, per_km: 18, min_km_per_day: 250, driver_allowance_per_day: 300, night_allowance: 200 },
    one_way: blankPrices().one_way,
    local: [{ id: null, package_hours: 8, package_km: 80, package_price: 2800, extra_km_rate: 18, extra_hour_rate: 200 }],
    airport: { id: null, airport_price: 1500, airport_included_km: 40, extra_km_rate: 18 },
  };

  it("leaves a vehicle without prices blank, as for a driver on a salary", () => {
    const r = driverSchema.safeParse({ ...base, vehicles: [car("KA 01 AB 1234")] });
    expect(r.success && r.data.vehicles[0]).toMatchObject(blankPrices());
    expect(r.success && priceRows(r.data.vehicles[0]!)).toEqual([]);
  });

  it("saves one row per priced trip and reads them back the same", () => {
    const r = driverSchema.safeParse({ ...base, vehicles: [priced] });
    expect(r.success).toBe(true);
    const rows = r.success ? priceRows(r.data.vehicles[0]!) : [];
    expect(rows.map((x) => x.row.trip_type)).toEqual(["round_trip", "local", "airport"]);
    const back = pricesFromRows(rows.map((x, i) => ({ ...x.row, id: `r${i}` })));
    expect(back.round_trip).toEqual({ ...priced.round_trip, id: "r0" });
    expect(back.local).toEqual([{ ...priced.local[0], id: "r1" }]);
    expect(back.airport).toEqual({ ...priced.airport, id: "r2" });
    expect(back.one_way.per_km).toBeNull();
  });

  it("flags numbers typed for a trip without its main price, like a vendor's", () => {
    const half = { ...priced, round_trip: { ...priced.round_trip, per_km: null } };
    expect(paths({ ...base, vehicles: [half] })).toEqual(["vehicles.0.round_trip.per_km: Add the rate per km, or clear this trip"]);
  });
});
