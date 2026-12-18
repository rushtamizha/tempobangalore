import { z } from "zod";

// Shared (client + server) validation for the booking journey.
// Datetimes travel as "YYYY-MM-DDTHH:mm" in IST from the form and are converted server-side.

export const TRIP_TYPES = ["round_trip", "one_way", "local", "airport"] as const;
export type TripType = (typeof TRIP_TYPES)[number];

/** Trips anyone can choose. One way is no longer offered (12 December 2026); it stays above so older trips still open. */
export const BOOKABLE_TRIPS = ["round_trip", "local", "airport"] as const;
export type BookableTrip = (typeof BOOKABLE_TRIPS)[number];
/** The trip to open for a link, page or post: an old one-way one opens the outstation form. */
export const bookableTrip = (t: string | null | undefined): BookableTrip | undefined =>
  t === "one_way" ? "round_trip" : BOOKABLE_TRIPS.find((x) => x === t);

export const TRIP_LABELS: Record<TripType, string> = {
  round_trip: "Outstation Trip",
  one_way: "One Way",
  local: "Local Trip",
  airport: "Airport Trip",
};

export const BOOKING_RULES = { minLeadHours: 3, maxAdvanceDays: 365, maxTripDays: 30 };

const localDateTime = z
  .string({ required_error: "Select date & time" })
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Select date & time");

export const placeSchema = z.object({
  label: z.string().trim().min(3, "Enter a location").max(200, "Location is too long"),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  placeId: z.string().max(300).optional(),
});
export type Place = z.infer<typeof placeSchema>;

const toMs = (local: string) => new Date(`${local}:00+05:30`).getTime();

function checkPickup(pickupAt: string, ctx: z.RefinementCtx, now = Date.now()) {
  const t = toMs(pickupAt);
  if (t < now + BOOKING_RULES.minLeadHours * 3_600_000) {
    ctx.addIssue({ code: "custom", path: ["pickupAt"], message: `Pickup must be at least ${BOOKING_RULES.minLeadHours} hours from now` });
  } else if (t > now + BOOKING_RULES.maxAdvanceDays * 86_400_000) {
    ctx.addIssue({ code: "custom", path: ["pickupAt"], message: "Pickup is too far in the future" });
  }
}

const roundTrip = z.object({
  tripType: z.literal("round_trip"),
  pickup: placeSchema,
  destination: placeSchema,
  pickupAt: localDateTime,
  returnAt: localDateTime,
});
const oneWay = z.object({
  tripType: z.literal("one_way"),
  pickup: placeSchema,
  destination: placeSchema,
  pickupAt: localDateTime,
});
const local = z.object({
  tripType: z.literal("local"),
  pickup: placeSchema,
  packageKey: z.string().regex(/^\d{1,2}-\d{1,4}$/, "Select a package"),
  pickupAt: localDateTime,
});
const airport = z.object({
  tripType: z.literal("airport"),
  direction: z.enum(["pickup", "drop"], { required_error: "Choose pickup or drop" }),
  airportCode: z.string().trim().min(3, "Select an airport").max(8),
  terminal: z.string().trim().min(1, "Select a terminal").max(40),
  location: placeSchema,
  pickupAt: localDateTime,
});

export const journeySchema = z
  .discriminatedUnion("tripType", [roundTrip, oneWay, local, airport])
  .superRefine((j, ctx) => {
    checkPickup(j.pickupAt, ctx);
    if (j.tripType === "round_trip") {
      const diff = toMs(j.returnAt) - toMs(j.pickupAt);
      if (diff <= 0) ctx.addIssue({ code: "custom", path: ["returnAt"], message: "Return must be after pickup" });
      else if (diff > BOOKING_RULES.maxTripDays * 86_400_000)
        ctx.addIssue({ code: "custom", path: ["returnAt"], message: `Trips can be up to ${BOOKING_RULES.maxTripDays} days` });
    }
    if ((j.tripType === "round_trip" || j.tripType === "one_way") &&
        j.pickup.label.trim().toLowerCase() === j.destination.label.trim().toLowerCase()) {
      ctx.addIssue({ code: "custom", path: ["destination"], message: "Destination must differ from pickup" });
    }
  });
export type Journey = z.infer<typeof journeySchema>;

/** Indian mobile: optional +91 / 0 prefix, 10 digits starting 6–9. Normalised to +91XXXXXXXXXX. */
export const indianMobile = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .refine((s) => /^(?:\+91|91|0)?[6-9]\d{9}$/.test(s), "Enter a valid 10-digit Indian mobile number")
  .transform((s) => `+91${s.slice(-10)}`);

// Spam checks every public form carries: an empty hidden field, the time the form opened and the Turnstile token.
const antiBotFields = {
  website: z.string().max(0).optional().or(z.literal("")),
  startedAt: z.coerce.number().optional(),
  turnstileToken: z.string().max(4000).optional(),
};

/** Email is optional on the website: name and mobile are enough to call back. Anything typed must be a real address. */
const optionalEmail = z.string().trim().toLowerCase().max(120)
  .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email")
  .optional();

export const enquirySchema = z.object({
  idempotencyKey: z.string().uuid(),
  journey: journeySchema,
  categorySlug: z.string().max(60).optional(),
  capacity: z.coerce.number().int().min(1).max(80).optional(),
  fullName: z.string().trim().min(2, "Enter your full name").max(80).regex(/^[\p{L} .'-]+$/u, "Use letters only"),
  phone: indianMobile,
  email: optionalEmail,
  // The form no longer asks for it (the search already has the place). Still accepted, so a booking page opened
  // before this change can be submitted; the server falls back to the place from the search.
  pickupAddress: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  ...antiBotFields,
}).strict();
export type EnquiryInput = z.input<typeof enquirySchema>;

export const passengerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter name").max(80),
  age: z.coerce.number().int().min(0).max(120).optional().or(z.literal("").transform(() => undefined)),
});

export const bookingRequestSchema = z.object({
  idempotencyKey: z.string().uuid(),
  modelSlug: z.string().min(1).max(80),
  contactEmail: optionalEmail,
  couponCode: z.string().trim().toUpperCase().max(30).regex(/^[A-Z0-9-]*$/, "Invalid code").optional().or(z.literal("")),
  passengers: z.array(passengerSchema).max(60).default([]),
  consent: z.literal(true, { errorMap: () => ({ message: "Please accept the terms to continue" }) }),
  ...antiBotFields,
}).strict();
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;

export function parseLocalPackageKey(key: string) {
  const [h, k] = key.split("-").map(Number);
  return { hours: h!, km: k! };
}
