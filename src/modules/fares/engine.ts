// Centralised, pure fare calculator. All inputs come from admin-managed tables; nothing is
// taken from the browser except the journey itself. Returns a "quote" result instead of a
// number whenever data is incomplete, so we never display an inaccurate or ₹0 fare.

import type { Journey } from "@/modules/bookings/schemas";
import { parseLocalPackageKey } from "@/modules/bookings/schemas";
import { INDIAN_STATES } from "./states";

export type Money = number;

interface Effective {
  id: string;
  effective_from: string; // YYYY-MM-DD
  effective_to: string | null;
  is_active: boolean;
}

export interface FareRule extends Effective {
  model_id: string;
  trip_type: "round_trip" | "one_way";
  per_km: Money;
  min_km_per_day: number;
  driver_allowance_per_day: Money;
  night_allowance: Money;
  extra_km_rate: Money | null;
  extra_hour_rate: Money | null;
  tax_percent: number;
}

export interface RouteFare extends Effective {
  model_id: string;
  origin: string;
  destination: string;
  destination_aliases: string[];
  distance_km: number | null;
  duration_text: string | null;
  distance_verified: boolean;
  permit_charge: Money;
}

export interface LocalPackage extends Effective {
  model_id: string;
  label: string;
  hours: number;
  km: number;
  price: Money;
  extra_km_rate: Money | null;
  extra_hour_rate: Money | null;
  tax_percent: number;
}

/**
 * One km range of a vehicle's airport transfer price: `price` covers a trip of up to `included_km` km by road between
 * the airport and the customer's place. A vehicle has a row per range. A row with no km (0) is one price for any
 * distance. `extra_km_rate` prices the km past the last range; without it a longer trip gets a quote.
 */
export interface AirportFare extends Effective {
  model_id: string;
  airport_code: string;
  direction: "pickup" | "drop";
  price: Money;
  included_km: number;
  extra_km_rate: Money | null;
  tax_percent: number;
}

export interface PermitCharge {
  id: string;
  model_id: string | null;
  state_name: string;
  keywords: string[];
  amount: Money;
  is_active: boolean;
}

export interface DiscountRule {
  id: string;
  name: string;
  code: string | null;
  kind: "percent" | "flat";
  value: number;
  max_discount: Money | null;
  min_fare: Money;
  trip_types: string[];
  model_ids: string[];
  auto_apply: boolean;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  used_count: number;
  is_active: boolean;
}

export interface PricingData {
  fareRules: FareRule[];
  routeFares: RouteFare[];
  localPackages: LocalPackage[];
  airportFares: AirportFare[];
  permits: PermitCharge[];
  discounts: DiscountRule[];
}

export interface FareInput {
  journey: Journey;
  modelId: string;
  pricing: PricingData;
  /** One-way road distance in km from a trusted server-side source, or null when unknown. */
  distanceKm: number | null;
  /** Said with the fare when the distance is approximate. */
  distanceNote?: string | null;
  couponCode?: string | null;
  now?: Date;
  baseInclusions?: string[];
  baseExclusions?: string[];
  /**
   * Driver bata and night allowance on outstation trips. "extra" (the website): customers pay them on the trip, so
   * they are listed under Not included. "included": what a vendor or driver charges us, which covers them.
   */
  allowances?: "extra" | "included";
}

export interface FareLine {
  label: string;
  formula?: string;
  amount: Money;
}

export interface PricedFare {
  kind: "priced";
  currency: "INR";
  lines: FareLine[];
  subtotal: Money;
  discount: { id: string; label: string; code: string | null; amount: Money } | null;
  taxableAmount: Money;
  taxPercent: number;
  tax: Money;
  total: Money;
  includedKm: number | null;
  extraKmRate: Money | null;
  extraHourRate: Money | null;
  /** The road to the destination, one way. Outstation trips only. */
  distanceKm: number | null;
  /** The road between the airport and the customer's place, for an airport transfer priced by km range. */
  airportKm?: number | null;
  inclusions: string[];
  exclusions: string[];
  notes: string[];
  couponError: string | null;
  ruleRefs: Record<string, string>;
  calculatedAt: string;
}

export interface QuoteOnly {
  kind: "quote";
  reason: string;
  couponError: string | null;
  calculatedAt: string;
  /**
   * An outstation trip whose road distance isn't known yet still has a price per km, and a daily minimum puts a floor
   * under the fare: it can't cost less than the minimum km for its days. `minimumTotal` includes GST.
   */
  rate?: OutstationRate;
}

export interface OutstationRate {
  perKm: Money;
  minimumKm: number | null;
  minimumTotal: Money | null;
  taxPercent: number;
}

export type FareResult = PricedFare | QuoteOnly;

const DAY = 86_400_000;
const round = (n: number) => Math.round(n);
const rupee = (n: number) => `₹${round(n).toLocaleString("en-IN")}`;
const normalise = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");

/** Calendar date in IST for a "YYYY-MM-DDTHH:mm" local value. */
const localDate = (local: string) => local.slice(0, 10);

/**
 * The local packages the booking forms offer: every hours and km pair that at least one vehicle has a live price for,
 * shortest first. Rows that are switched off or whose price ended before `today` don't count.
 */
export function packageChoices(rows: Pick<LocalPackage, "hours" | "km" | "is_active" | "effective_to">[], today: string) {
  const seen = new Map<string, { label: string; hours: number; km: number }>();
  for (const r of rows) {
    const hours = Number(r.hours), km = Number(r.km);
    if (!r.is_active || (r.effective_to && r.effective_to < today) || !(hours > 0) || !(km > 0)) continue;
    const key = `${hours}-${km}`;
    if (!seen.has(key)) seen.set(key, { label: `${hours} ${hours === 1 ? "hr" : "hrs"} / ${km} km`, hours, km });
  }
  return [...seen.values()].sort((a, b) => a.hours - b.hours || a.km - b.km);
}

/** Pick the rule effective on the given date: active, within its window, latest effective_from wins. */
export function pickEffective<T extends Effective>(rows: T[], onDate: string): T | undefined {
  return rows
    .filter((r) => r.is_active && r.effective_from <= onDate && (!r.effective_to || r.effective_to >= onDate))
    .sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0];
}

/** Inclusive number of calendar days between pickup and return (IST). */
export function tripDays(pickupAt: string, returnAt: string) {
  const a = Date.parse(`${localDate(pickupAt)}T00:00:00Z`);
  const b = Date.parse(`${localDate(returnAt)}T00:00:00Z`);
  return Math.max(1, Math.round((b - a) / DAY) + 1);
}

export function matchesPlace(label: string, names: string[]) {
  const hay = ` ${normalise(label)} `;
  return names.some((n) => n && hay.includes(` ${normalise(n).trim()} `));
}

export function findRoute(routes: RouteFare[], modelId: string, destinationLabel: string, onDate: string) {
  const candidates = routes.filter(
    (r) => r.model_id === modelId && matchesPlace(destinationLabel, [r.destination, ...r.destination_aliases]),
  );
  return pickEffective(candidates, onDate);
}

/**
 * The permit for the state a trip ends in. A destination that names its state goes by that name alone, so
 * "Hosur Road, Bengaluru, Karnataka" isn't taken for Hosur in Tamil Nadu. Otherwise one of the state's places decides.
 */
export function findPermit(permits: PermitCharge[], modelId: string, destinationLabel: string) {
  const live = permits.filter((p) => p.is_active && p.amount > 0);
  const named = INDIAN_STATES.filter((s) => matchesPlace(destinationLabel, [s])).map(normalise);
  const matches = named.length
    ? live.filter((p) => named.includes(normalise(p.state_name)))
    : live.filter((p) => matchesPlace(destinationLabel, [p.state_name, ...(p.keywords ?? [])]));
  return matches.find((p) => p.model_id === modelId) ?? matches.find((p) => p.model_id === null);
}

/** The states whose permit goes in a fare, for the pages that explain fares. A vehicle's own permits count for it. */
export function permitStates(permits: PermitCharge[], modelId?: string) {
  return [...new Set(permits.filter((p) => p.is_active && p.amount > 0 && (p.model_id === null || p.model_id === modelId)).map((p) => p.state_name))].sort();
}

/** Whether a fare has the state permit in it. */
export const hasPermitLine = (fare: FareResult | null | undefined) => fare?.kind === "priced" && fare.lines.some((l) => /permit/i.test(l.label));

/** How a km range reads: "Up to 100 km" for the first, "100 to 200 km" after it. A range of 0 km has no limit. */
export function airportRangeLabel(km: number, previous: number | null) {
  if (!km) return "Any distance";
  return previous ? `${previous} to ${km} km` : `Up to ${km} km`;
}

/**
 * The airport transfer price for a distance. Ranges are checked shortest first and the first that fits wins; a row
 * with no km fits any distance. Past the last range the extra km are charged at its rate, if it has one.
 */
export function pickAirportRange(rows: AirportFare[], km: number | null): { fare: AirportFare; extraKm: number } | { reason: string } | null {
  // One row per range: when two overlap, the later to take effect wins.
  const byKm = new Map<number, AirportFare>();
  for (const r of [...rows].sort((a, b) => a.effective_from.localeCompare(b.effective_from))) byKm.set(r.included_km > 0 ? r.included_km : 0, r);
  const ranges = [...byKm.values()].sort((a, b) => (a.included_km || Infinity) - (b.included_km || Infinity));
  if (!ranges.length) return null;
  if (km == null) {
    return ranges.length === 1 ? { fare: ranges[0]!, extraKm: 0 } : { reason: "We confirm the airport transfer price once we know how far your place is from the airport" };
  }
  const fits = ranges.find((r) => !r.included_km || km <= r.included_km);
  if (fits) return { fare: fits, extraKm: 0 };
  const last = ranges[ranges.length - 1]!;
  if (last.extra_km_rate) return { fare: last, extraKm: km - last.included_km };
  return { reason: `Trips over ${last.included_km} km from the airport are priced by our team` };
}

function selectDiscount(
  discounts: DiscountRule[],
  ctx: { modelId: string; tripType: string; subtotal: number; now: Date; coupon?: string | null },
): { rule: DiscountRule | null; couponError: string | null } {
  const eligible = (d: DiscountRule) =>
    d.is_active &&
    (!d.starts_at || new Date(d.starts_at) <= ctx.now) &&
    (!d.ends_at || new Date(d.ends_at) >= ctx.now) &&
    (d.trip_types.length === 0 || d.trip_types.includes(ctx.tripType)) &&
    (d.model_ids.length === 0 || d.model_ids.includes(ctx.modelId)) &&
    ctx.subtotal >= d.min_fare &&
    (d.usage_limit === null || d.used_count < d.usage_limit);

  let couponError: string | null = null;
  if (ctx.coupon) {
    const code = ctx.coupon.trim().toUpperCase();
    const rule = discounts.find((d) => d.code?.toUpperCase() === code);
    if (rule && eligible(rule)) return { rule, couponError: null };
    couponError = rule ? "This coupon is not applicable to your trip" : "Invalid coupon code";
  }
  const auto = discounts.filter((d) => d.auto_apply && !d.code && eligible(d));
  const best = auto.sort((a, b) => discountAmount(b, ctx.subtotal) - discountAmount(a, ctx.subtotal))[0] ?? null;
  return { rule: best, couponError };
}

function discountAmount(d: DiscountRule, subtotal: number) {
  const raw = d.kind === "percent" ? (subtotal * d.value) / 100 : d.value;
  return round(Math.min(raw, d.max_discount ?? Infinity, subtotal));
}

const quote = (reason: string, couponError: string | null = null): QuoteOnly => ({
  kind: "quote",
  reason,
  couponError,
  calculatedAt: new Date().toISOString(),
});

/** What customers pay on the trip itself, so an outstation fare never covers it. The first match names the item. */
const TRIP_EXTRAS: [string, RegExp][] = [
  ["night", /night/i], ["bata", /\bbatt?a\b|driver allowance/i], ["toll", /\btolls?\b/i], ["parking", /parking/i], ["permit", /permit/i],
];
const tripExtra = (label: string) => TRIP_EXTRAS.find(([, match]) => match.test(label))?.[0] ?? null;

/** "Base fare" typed into a vehicle's included list is the fare itself, not something the fare covers. */
const coveredItem = (label: string) => !/^base\s*fares?$/i.test(label.trim());

/**
 * The "Not included" list of an outstation fare: driver bata, night allowance, toll, parking and state permit, with
 * the amounts we know, then anything else the vehicle or the site lists as extra.
 */
function outstationExtras(rule: FareRule, permitInFare: boolean, base: string[]) {
  const known: Record<string, string> = {
    bata: rule.driver_allowance_per_day > 0 ? `Driver bata (${rupee(rule.driver_allowance_per_day)} a day)` : "Driver bata",
    ...(rule.night_allowance > 0 ? { night: `Driver night allowance (${rupee(rule.night_allowance)} a night)` } : {}),
    toll: "Toll charges",
    parking: "Parking fees",
    ...(!permitInFare && { permit: "State permit" }),
  };
  // A permit already in the fare drops out of the vehicle's own extras too.
  return [...Object.values(known), ...base.filter((x) => { const k = tripExtra(x); return !(k && (known[k] || (k === "permit" && permitInFare))); })];
}

/**
 * What a vehicle's page lists as covered and as paid on top. The vehicle's own lists are typed in the admin, where
 * driver allowance often sits under "included"; on an outstation trip the trip costs never are.
 */
export function vehicleCover({ inclusions, exclusions }: { inclusions: string[]; exclusions: string[] }) {
  const listed = new Set(exclusions.map(tripExtra));
  const missing = Object.entries({ toll: "Toll charges", parking: "Parking fees", permit: "State permit" }).filter(([k]) => !listed.has(k));
  return {
    included: inclusions.filter((x) => !tripExtra(x) && coveredItem(x)),
    extra: ["Driver bata on outstation trips", ...exclusions.filter((x) => tripExtra(x) !== "bata"), ...missing.map(([, label]) => label)],
  };
}

/** The rate and the least an outstation trip can cost, for a trip whose distance isn't known. GST as on a fare. */
function outstationRate(rule: FareRule, minKm: number): OutstationRate {
  const base = round(minKm * rule.per_km);
  return {
    perKm: rule.per_km,
    minimumKm: minKm > 0 ? minKm : null,
    minimumTotal: minKm > 0 ? base + round((base * rule.tax_percent) / 100) : null,
    taxPercent: rule.tax_percent,
  };
}

export function calculateFare(input: FareInput): FareResult {
  const { journey: j, modelId, pricing, now = new Date() } = input;
  const onDate = localDate(j.pickupAt);
  const lines: FareLine[] = [];
  const notes: string[] = [];
  const refs: Record<string, string> = {};
  let inclusions = [...(input.baseInclusions ?? [])];
  let exclusions = [...(input.baseExclusions ?? [])];
  let taxPercent = 0;
  let includedKm: number | null = null;
  let extraKmRate: number | null = null;
  let extraHourRate: number | null = null;
  let distanceKm = input.distanceKm && input.distanceKm > 0 ? round(input.distanceKm) : null;
  let airportKm: number | null = null;

  if (j.tripType === "round_trip" || j.tripType === "one_way") {
    // Outstation trips are charged per km for the road distance both ways: the vehicle has to come back to where it
    // started. Enquiries saved as one way, from when the site still offered it, are priced the same.
    const route = findRoute(pricing.routeFares, modelId, j.destination.label, onDate);
    if (route) refs.routeFareId = route.id;
    if (!distanceKm && route?.distance_verified && route.distance_km) distanceKm = route.distance_km;
    else if (distanceKm && input.distanceNote) notes.push(input.distanceNote);
    const rule = pickEffective(
      pricing.fareRules.filter((r) => r.model_id === modelId && r.trip_type === "round_trip"),
      onDate,
    );
    if (!rule) return quote("The fare for this vehicle is not published yet");
    const days = j.tripType === "round_trip" ? tripDays(j.pickupAt, j.returnAt) : 1;
    const minKm = days * rule.min_km_per_day;
    if (!distanceKm) return { ...quote("We need to confirm the road distance for this trip"), ...(rule.per_km > 0 && { rate: outstationRate(rule, minKm) }) };
    refs.fareRuleId = rule.id;
    taxPercent = rule.tax_percent;
    extraKmRate = rule.extra_km_rate ?? rule.per_km;
    extraHourRate = rule.extra_hour_rate;

    const byMinimum = minKm > distanceKm * 2;
    includedKm = byMinimum ? minKm : distanceKm * 2;
    const perDay = `${rule.min_km_per_day} km a day`;
    const span = `${days} day${days > 1 ? "s" : ""}`;
    // Customers see the distance to their destination, never the doubled figure, and are told the fare covers both ways.
    lines.push({
      label: "Outstation fare",
      formula: byMinimum ? `Minimum ${perDay} for ${span}, at ${rupee(rule.per_km)} a km` : `At ${rupee(rule.per_km)} a km, to your destination and back`,
      amount: round(includedKm * rule.per_km),
    });
    const extraKm = `Extra km, such as sightseeing or a longer route, cost ${rupee(extraKmRate)} a km.`;
    notes.push(byMinimum ? `The fare covers ${perDay}. ${extraKm}` : `The fare covers the direct road to your destination and back. ${extraKm}`);

    if (input.allowances === "included") {
      const nights = days - 1;
      if (rule.driver_allowance_per_day > 0) {
        lines.push({ label: "Driver allowance", formula: `${rupee(rule.driver_allowance_per_day)} × ${span}`, amount: round(rule.driver_allowance_per_day * days) });
      }
      if (nights > 0 && rule.night_allowance > 0) {
        lines.push({ label: "Driver night allowance", formula: `${rupee(rule.night_allowance)} × ${nights} night${nights > 1 ? "s" : ""}`, amount: round(rule.night_allowance * nights) });
      }
    } else {
      // A trip into a state we charge a permit for has it in the fare. A permit saved on a checked route comes first.
      const state = findPermit(pricing.permits, modelId, j.destination.label);
      const permit = route?.permit_charge ? { label: "State permit", amount: route.permit_charge } : state ? { label: `${state.state_name} permit`, amount: state.amount } : null;
      if (permit) lines.push({ label: permit.label, formula: "For the vehicle to enter the state", amount: round(permit.amount) });
      inclusions = inclusions.filter((x) => !tripExtra(x));
      exclusions = outstationExtras(rule, Boolean(permit), exclusions);
    }
  } else if (j.tripType === "local") {
    const { hours, km } = parseLocalPackageKey(j.packageKey);
    const pkg = pickEffective(
      pricing.localPackages.filter((p) => p.model_id === modelId && p.hours === hours && p.km === km),
      onDate,
    );
    if (!pkg) return quote("This local package is not available for this vehicle yet");
    refs.localPackageId = pkg.id;
    lines.push({ label: `Local package ${pkg.label}`, formula: `${pkg.hours} hrs / ${pkg.km} km`, amount: pkg.price });
    taxPercent = pkg.tax_percent;
    includedKm = pkg.km;
    extraKmRate = pkg.extra_km_rate;
    extraHourRate = pkg.extra_hour_rate;
    notes.push(`Package includes ${pkg.hours} hours and ${pkg.km} km within Bangalore city limits.`);
  } else {
    // Priced by km range: the road between the airport and the customer's place picks the range.
    airportKm = distanceKm;
    distanceKm = null;
    const live = pricing.airportFares.filter((f) => f.model_id === modelId && f.airport_code === j.airportCode && f.direction === j.direction
      && f.price > 0 && f.is_active && f.effective_from <= onDate && (!f.effective_to || f.effective_to >= onDate));
    const picked = pickAirportRange(live, airportKm);
    if (!picked) return quote("Our team confirms the airport transfer price for this vehicle");
    if ("reason" in picked) return quote(picked.reason);
    const { fare, extraKm } = picked;
    refs.airportFareId = fare.id;
    const place = j.direction === "pickup" ? "drop" : "pickup";
    lines.push({
      label: j.direction === "pickup" ? "Airport pickup transfer" : "Airport drop transfer",
      ...(airportKm != null && { formula: fare.included_km && !extraKm ? `${airportKm} km by road, the price for up to ${fare.included_km} km` : `${airportKm} km by road` }),
      amount: fare.price,
    });
    if (extraKm > 0 && fare.extra_km_rate) {
      lines.push({ label: "Extra km", formula: `${extraKm} km past ${fare.included_km} km, at ${rupee(fare.extra_km_rate)} a km`, amount: round(extraKm * fare.extra_km_rate) });
    }
    taxPercent = fare.tax_percent;
    includedKm = fare.included_km || null;
    extraKmRate = fare.extra_km_rate;
    if (airportKm != null) {
      notes.push(`The price covers the road between the airport and your ${place} place.`);
      if (input.distanceNote) notes.push(input.distanceNote);
    } else if (fare.included_km) {
      notes.push(`Includes up to ${fare.included_km} km.${fare.extra_km_rate ? ` Extra km at ${rupee(fare.extra_km_rate)}/km.` : ""}`);
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const { rule: disc, couponError } = selectDiscount(pricing.discounts, {
    modelId,
    tripType: j.tripType,
    subtotal,
    now,
    coupon: input.couponCode,
  });
  const discount = disc
    ? { id: disc.id, label: disc.name, code: disc.code, amount: discountAmount(disc, subtotal) }
    : null;
  const taxableAmount = subtotal - (discount?.amount ?? 0);
  const tax = round((taxableAmount * taxPercent) / 100);
  const total = taxableAmount + tax;

  // GST that is already in the total isn't an extra.
  if (tax > 0) exclusions = exclusions.filter((x) => !/\b(gst|tax(es)?)\b/i.test(x));

  // Never present a zero/negative total as a real fare.
  if (!(subtotal > 0) || !(total > 0)) return quote("Pricing for this trip requires a custom quote", couponError);

  return {
    kind: "priced",
    currency: "INR",
    lines,
    subtotal,
    discount,
    taxableAmount,
    taxPercent,
    tax,
    total,
    includedKm,
    extraKmRate,
    extraHourRate,
    distanceKm,
    ...(airportKm != null && { airportKm }),
    inclusions: [...new Set(inclusions)].filter(coveredItem),
    exclusions: [...new Set(exclusions)].filter((e) => !inclusions.some((i) => i.toLowerCase() === e.toLowerCase())),
    notes,
    couponError,
    ruleRefs: refs,
    calculatedAt: now.toISOString(),
  };
}

/** Lowest genuine published "from" price for a model, for tariff displays. Null when nothing is published. */
export function startingPrice(modelId: string, pricing: PricingData, onDate: string) {
  const perKm = pickEffective(pricing.fareRules.filter((r) => r.model_id === modelId && r.trip_type === "round_trip"), onDate);
  const pkgs = pricing.localPackages.filter((p) => p.model_id === modelId && pickEffective([p], onDate));
  const cheapestPkg = pkgs.sort((a, b) => a.price - b.price)[0];
  return {
    perKm: perKm && perKm.per_km > 0 ? perKm.per_km : null,
    minKmPerDay: perKm?.min_km_per_day ?? null,
    driverAllowance: perKm?.driver_allowance_per_day ?? null,
    localFrom: cheapestPkg && cheapestPkg.price > 0 ? cheapestPkg : null,
  };
}
