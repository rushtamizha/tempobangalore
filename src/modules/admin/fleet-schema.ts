import { z } from "zod";

/*
 * What the Our vehicles form sends: one vehicle type with its details, photos, our own number plates and the
 * website prices for every kind of trip. A trip is offered when its main price is filled in; other numbers
 * typed without it are a mistake, not a skip. Kept apart from the server action so it can be tested.
 */

export const VIEWS = ["exterior", "interior", "seats", "luggage", "other"] as const;
export const MAX_FLEET_PHOTOS = 24;

const id = z.string().uuid();
const money = z.coerce.number().min(0, "Can't be negative").max(1_000_000, "Too large").nullable();
const whole = (max: number) => z.coerce.number().int("Whole numbers only").min(0, "Can't be negative").max(max, "Too large").nullable();
const words = z.array(z.string().trim().min(1).max(60)).max(30);
/** Uploads to our Cloudinary account, or pictures that ship with the site. */
const photoUrl = z.string().trim().max(500).refine((u) => u.startsWith("https://res.cloudinary.com/") || /^\/images\/[^<>"]+$/.test(u), "Upload the photo again");
const typed = (...xs: (number | null)[]) => xs.some((x) => x != null && x !== 0);
export const plate = (v: string) => v.trim().toUpperCase().replace(/\s+/g, " ");

const photo = z.object({
  id: id.nullable(),
  url: photoUrl,
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
  view: z.enum(VIEWS),
  alt: z.string().trim().min(3, "Add a short caption").max(160, "Too long"),
}).strict();

const plateRow = z.object({
  id: id.nullable(),
  registration_no: z.string().trim().min(4, "Add the number plate").max(20, "Too long"),
  status: z.enum(["active", "maintenance", "retired"]),
}).strict();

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
  id: id.nullable(), hours: whole(48), km: whole(2000), price: money, extra_km_rate: money, extra_hour_rate: money,
}).strict().superRefine((r, ctx) => {
  if (!typed(r.hours, r.km, r.price, r.extra_km_rate, r.extra_hour_rate)) return; // an empty row is skipped
  if (!r.hours) ctx.addIssue({ code: "custom", path: ["hours"], message: "Add the hours" });
  if (!r.km) ctx.addIssue({ code: "custom", path: ["km"], message: "Add the km" });
  if (!r.price) ctx.addIssue({ code: "custom", path: ["price"], message: "Add the price" });
});
const airport = z.object({
  airport_id: id, pickup_id: id.nullable(), pickup: money, drop_id: id.nullable(), drop: money, included_km: whole(2000), extra_km_rate: money,
}).strict().superRefine((r, ctx) => {
  if (r.pickup === 0) ctx.addIssue({ code: "custom", path: ["pickup"], message: "Add the price, or leave it blank" });
  if (r.drop === 0) ctx.addIssue({ code: "custom", path: ["drop"], message: "Add the price, or leave it blank" });
  if (r.pickup === null && r.drop === null && typed(r.included_km, r.extra_km_rate))
    ctx.addIssue({ code: "custom", path: ["pickup"], message: "Add a pickup or drop price, or clear this airport" });
});

export const fleetSchema = z.object({
  id: id.nullable(),
  name: z.string().trim().min(2, "Add the vehicle name").max(80, "Too long"),
  category_id: z.string().uuid("Choose the category"),
  seats: z.coerce.number({ invalid_type_error: "Add the seats" }).int("Whole numbers only").min(1, "Add the seats").max(80, "Up to 80"),
  availability: z.enum(["available", "enquiry_only", "hidden"]),
  is_ac: z.boolean(),
  is_luxury: z.boolean(),
  seating_layout: z.string().trim().max(120).default(""),
  description: z.string().trim().max(4000).default(""),
  amenities: words,
  inclusions: words,
  exclusions: words,
  photos: z.array(photo).max(MAX_FLEET_PHOTOS, `Up to ${MAX_FLEET_PHOTOS} photos`),
  plates: z.array(plateRow).max(100),
  tax_percent: z.coerce.number().min(0, "Can't be negative").max(40, "Up to 40").nullable(),
  round_trip: roundTrip,
  one_way: oneWay,
  local: z.array(localPackage).max(12, "Up to 12 packages"),
  airports: z.array(airport).max(20),
}).strict().superRefine((v, ctx) => {
  const plates = new Set<string>();
  v.plates.forEach((x, i) => {
    const key = plate(x.registration_no);
    if (plates.has(key)) ctx.addIssue({ code: "custom", path: ["plates", i, "registration_no"], message: "Listed twice" });
    plates.add(key);
  });
  const packages = new Set<string>();
  v.local.forEach((p, i) => {
    if (!p.hours || !p.km) return;
    const key = `${p.hours}-${p.km}`;
    if (packages.has(key)) ctx.addIssue({ code: "custom", path: ["local", i, "hours"], message: "This package is listed twice" });
    packages.add(key);
  });
});

export type FleetInput = z.infer<typeof fleetSchema>;

/** One airport's transfer prices for every vehicle, from the Airport pricing table. Blank prices switch a row off. */
export const airportPricesSchema = z.object({
  airport_id: id,
  tax_percent: z.coerce.number().min(0, "Can't be negative").max(40, "Up to 40").nullable(),
  rows: z.array(z.object({
    model_id: id, pickup_id: id.nullable(), pickup: money, drop_id: id.nullable(), drop: money, included_km: whole(2000), extra_km_rate: money,
  }).strict().superRefine((r, ctx) => {
    if (r.pickup === 0) ctx.addIssue({ code: "custom", path: ["pickup"], message: "Add the price, or leave it blank" });
    if (r.drop === 0) ctx.addIssue({ code: "custom", path: ["drop"], message: "Add the price, or leave it blank" });
    if (r.pickup === null && r.drop === null && typed(r.included_km, r.extra_km_rate))
      ctx.addIssue({ code: "custom", path: ["pickup"], message: "Add a price, or clear this row" });
  })).max(100),
}).strict();

/** "8 hrs / 80 km", the label the website shows for a local package. */
export const packageLabel = (hours: number, km: number) => `${hours} hrs / ${km} km`;

/** A web address part from a name: "12 Seater Tempo Traveller" → "12-seater-tempo-traveller". */
export function slugify(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "vehicle";
}
