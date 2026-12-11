import { z } from "zod";
import { blankAirport, blankOneWay, blankRoundTrip } from "./vendor-fleet";
import { plate, tripPrices } from "./vendor-schema";

/*
 * What the driver form sends: the driver's details and the vehicles they usually drive, with what our own driver
 * charges for each one (the same fields as a vendor's prices). Kept apart from the server action so it can be tested
 * without a database.
 */

const id = z.string().uuid();
const text = (max: number) => z.string().trim().max(max).default("");

const vehicle = z.object({
  id: id.nullable(),
  model_id: z.string().uuid("Choose the vehicle type"),
  registration_no: z.string().trim().min(4, "Add the number plate").max(20, "Too long"),
  status: z.enum(["active", "maintenance", "retired"]),
  // Blank when left out: a vendor's driver goes by the vendor's prices, and a driver on a salary has none.
  round_trip: tripPrices.round_trip.default(blankRoundTrip()),
  one_way: tripPrices.one_way.default(blankOneWay()),
  local: tripPrices.local.default([]),
  airport: tripPrices.airport.default(blankAirport()),
}).strict();

export const driverSchema = z.object({
  id: id.nullable(),
  full_name: z.string().trim().min(2, "Add the driver's name").max(80, "Too long"),
  phone: z.string().trim().min(6, "Add the mobile number").max(20, "Too long"),
  license_no: text(30),
  /** Empty for our own driver. */
  vendor_id: id.nullable(),
  is_active: z.boolean(),
  notes: text(2000),
  vehicles: z.array(vehicle).max(10, "Up to 10 vehicles"),
}).strict().superRefine((d, ctx) => {
  const seen = new Set<string>();
  d.vehicles.forEach((v, i) => {
    const key = plate(v.registration_no);
    if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["vehicles", i, "registration_no"], message: "Listed twice" });
    seen.add(key);
  });
});

export type DriverInput = z.infer<typeof driverSchema>;
