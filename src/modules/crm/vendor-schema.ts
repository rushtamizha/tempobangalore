import { z } from "zod";
import { MAX_PHOTOS } from "./vendor-fleet";

/*
 * What the vendor form sends, and how its vehicle cards become vendor_rates rows. Kept apart from the server action
 * so it can be tested without a database.
 */

const id = z.string().uuid();
const text = (max: number) => z.string().trim().max(max).default("");
const money = z.coerce.number().min(0, "Can't be negative").max(1_000_000, "Too large").nullable();
const whole = (max: number) => z.coerce.number().int("Whole numbers only").min(0, "Can't be negative").max(max, "Too large").nullable();
export const plate = (v: string) => v.trim().toUpperCase().replace(/\s+/g, " ");
/** Photos are uploads to our Cloudinary account; the admin only shows images from there. */
const photo = z.string().trim().max(500).url("Upload the photo again").startsWith("https://res.cloudinary.com/", "Upload the photo again");
/** Something other than blank or zero was typed. */
const typed = (...xs: (number | null)[]) => xs.some((x) => x != null && x !== 0);

const vehicleRow = z.object({
  id: id.nullable(),
  registration_no: z.string().trim().min(4, "Add the number plate").max(20, "Too long"),
  status: z.enum(["active", "maintenance", "retired"]),
}).strict();

// A trip is offered when its main price is filled in. Other numbers typed without that price are a mistake, not a skip.
const roundTrip = z.object({
  id: id.nullable(), per_km: money, min_km_per_day: whole(2000), driver_allowance_per_day: money, night_allowance: money,
}).strict().superRefine((r, ctx) => {
  if (r.per_km === 0 || (r.per_km === null && typed(r.min_km_per_day, r.driver_allowance_per_day, r.night_allowance)))
    ctx.addIssue({ code: "custom", path: ["per_km"], message: "Add the rate per km, or clear this trip" });
});
const oneWay = z.object({
  id: id.nullable(), per_km: money, min_km_one_way: whole(2000), driver_allowance_per_day: money, extra_km_rate: money,
}).strict().superRefine((r, ctx) => {
  if (r.per_km === 0 || (r.per_km === null && typed(r.min_km_one_way, r.driver_allowance_per_day, r.extra_km_rate)))
    ctx.addIssue({ code: "custom", path: ["per_km"], message: "Add the rate per km, or clear this trip" });
});
const localPackage = z.object({
  id: id.nullable(), package_hours: whole(48), package_km: whole(2000), package_price: money, extra_km_rate: money, extra_hour_rate: money,
}).strict().superRefine((r, ctx) => {
  if (!typed(r.package_hours, r.package_km, r.package_price, r.extra_km_rate, r.extra_hour_rate)) return; // an empty row is skipped
  if (!r.package_hours) ctx.addIssue({ code: "custom", path: ["package_hours"], message: "Add the hours" });
  if (!r.package_km) ctx.addIssue({ code: "custom", path: ["package_km"], message: "Add the km" });
  if (!r.package_price) ctx.addIssue({ code: "custom", path: ["package_price"], message: "Add the price" });
});
const airport = z.object({
  id: id.nullable(), airport_price: money, airport_included_km: whole(2000), extra_km_rate: money,
}).strict().superRefine((r, ctx) => {
  if (r.airport_price === 0 || (r.airport_price === null && typed(r.airport_included_km, r.extra_km_rate)))
    ctx.addIssue({ code: "custom", path: ["airport_price"], message: "Add the transfer price, or clear this trip" });
});

/** The four kinds of trip a supplier prices: a vendor for each vehicle type, one of our drivers for each vehicle. */
export const tripPrices = {
  round_trip: roundTrip,
  one_way: oneWay,
  local: z.array(localPackage).max(10, "Up to 10 local packages"),
  airport,
};

const fleetItem = z.object({
  model_id: z.string().uuid("Choose the vehicle type"),
  vehicles: z.array(vehicleRow).max(50, "Up to 50 vehicles of one type"),
  cover: photo.or(z.literal("")),
  photos: z.array(photo).max(MAX_PHOTOS, `Up to ${MAX_PHOTOS} photos`),
  ...tripPrices,
}).strict();

export const vendorSchema = z.object({
  id: id.nullable(),
  name: z.string().trim().min(2, "Add the vendor's name").max(120),
  contact_person: text(80),
  phone: text(20),
  whatsapp: text(20),
  email: z.string().trim().max(120).refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Check the email"),
  city: text(60),
  address: text(300),
  gstin: z.string().trim().toUpperCase().max(15).default(""),
  pan: z.string().trim().toUpperCase().max(10).default(""),
  bank_details: text(300),
  upi_id: text(60),
  is_active: z.boolean(),
  notes: text(2000),
  fleet: z.array(fleetItem).max(30, "Up to 30 vehicle types"),
}).strict().superRefine((v, ctx) => {
  const types = new Set<string>();
  const plates = new Set<string>();
  v.fleet.forEach((item, i) => {
    if (types.has(item.model_id)) ctx.addIssue({ code: "custom", path: ["fleet", i, "model_id"], message: "This vehicle type is already listed above" });
    types.add(item.model_id);
    item.vehicles.forEach((x, j) => {
      const key = plate(x.registration_no);
      if (plates.has(key)) ctx.addIssue({ code: "custom", path: ["fleet", i, "vehicles", j, "registration_no"], message: "Listed twice" });
      plates.add(key);
    });
  });
});

export type Fleet = z.infer<typeof fleetItem>[];
type Prices = Pick<Fleet[number], keyof typeof tripPrices>;

/** The stored rows for one set of prices: one per priced trip, one per local package. Blank trips get no row. */
export function priceRows({ round_trip: rt, one_way: ow, local, airport: ap }: Prices) {
  const base = {
    per_km: null, min_km_per_day: 0, min_km_one_way: 0, driver_allowance_per_day: 0, night_allowance: 0, package_label: null, package_hours: null,
    package_km: null, package_price: null, airport_price: null, airport_included_km: null, extra_km_rate: null, extra_hour_rate: null, is_active: true,
  };
  return [
    ...(rt.per_km ? [{ id: rt.id, row: { ...base, trip_type: "round_trip", per_km: rt.per_km, min_km_per_day: rt.min_km_per_day ?? 0, driver_allowance_per_day: rt.driver_allowance_per_day ?? 0, night_allowance: rt.night_allowance ?? 0 } }] : []),
    ...(ow.per_km ? [{ id: ow.id, row: { ...base, trip_type: "one_way", per_km: ow.per_km, min_km_one_way: ow.min_km_one_way ?? 0, driver_allowance_per_day: ow.driver_allowance_per_day ?? 0, extra_km_rate: ow.extra_km_rate } }] : []),
    ...local.filter((p) => p.package_price).map((p) => ({ id: p.id, row: {
      ...base, trip_type: "local", package_hours: p.package_hours, package_km: p.package_km, package_price: p.package_price,
      package_label: `${p.package_hours} hrs / ${p.package_km} km`, extra_km_rate: p.extra_km_rate, extra_hour_rate: p.extra_hour_rate,
    } })),
    ...(ap.airport_price ? [{ id: ap.id, row: { ...base, trip_type: "airport", airport_price: ap.airport_price, airport_included_km: ap.airport_included_km, extra_km_rate: ap.extra_km_rate } }] : []),
  ];
}

/** The stored vendor_rates rows for the cards: one per priced trip, one per local package. */
export function rateRows(fleet: Fleet) {
  return fleet.flatMap((item) => priceRows(item).map(({ id, row }) => ({ id, row: { ...row, model_id: item.model_id } })));
}
