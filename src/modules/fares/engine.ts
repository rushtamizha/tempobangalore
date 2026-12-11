// Centralised, pure fare calculator. All inputs come from admin-managed tables; nothing is
// taken from the browser except the journey itself. Returns a "quote" result instead of a
// number whenever data is incomplete, so we never display an inaccurate or ₹0 fare.

import type { Journey } from "@/modules/bookings/schemas";
import { parseLocalPackageKey } from "@/modules/bookings/schemas";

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
  min_km_one_way: number;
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
  one_way_fare: Money | null;
  permit_charge: Money;
  toll_included: boolean;
  tax_percent: number;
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
  couponCode?: string | null;
  now?: Date;
  baseInclusions?: string[];
  baseExclusions?: string[];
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
  distanceKm: number | null;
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
}

export type FareResult = PricedFare | QuoteOnly;

const DAY = 86_400_000;
const round = (n: number) => Math.round(n);
const rupee = (n: number) => `₹${round(n).toLocaleString("en-IN")}`;
const normalise = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");

/** Calendar date in IST for a "YYYY-MM-DDTHH:mm" local value. */
const localDate = (local: string) => local.slice(0, 10);

/** Pick the rule effective on the given date: active, within its window, latest effective_from wins. */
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

function findPermit(permits: PermitCharge[], modelId: string, destinationLabel: string) {
  const matches = permits.filter((p) => p.is_active && matchesPlace(destinationLabel, p.keywords));
  return matches.find((p) => p.model_id === modelId) ?? matches.find((p) => p.model_id === null);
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

export function calculateFare(input: FareInput): FareResult {
  const { journey: j, modelId, pricing, now = new Date() } = input;
  const onDate = localDate(j.pickupAt);
  const lines: FareLine[] = [];
  const notes: string[] = [];
  const refs: Record<string, string> = {};
  const inclusions = [...(input.baseInclusions ?? [])];
  const exclusions = [...(input.baseExclusions ?? [])];
  let taxPercent = 0;
  let includedKm: number | null = null;
  let extraKmRate: number | null = null;
  let extraHourRate: number | null = null;
  let distanceKm = input.distanceKm && input.distanceKm > 0 ? round(input.distanceKm) : null;

  if (j.tripType === "round_trip" || j.tripType === "one_way") {
    const route = findRoute(pricing.routeFares, modelId, j.destination.label, onDate);
    if (route) refs.routeFareId = route.id;
    if (!distanceKm && route?.distance_verified && route.distance_km) distanceKm = route.distance_km;
    const rule = pickEffective(
      pricing.fareRules.filter((r) => r.model_id === modelId && r.trip_type === j.tripType),
      onDate,
    );
    if (rule) refs.fareRuleId = rule.id;

    if (j.tripType === "one_way" && route?.one_way_fare) {
      lines.push({ label: `Fixed fare ${route.origin} → ${route.destination}`, amount: route.one_way_fare });
      taxPercent = route.tax_percent;
      includedKm = route.distance_verified ? route.distance_km : null;
      extraKmRate = rule?.extra_km_rate ?? null;
    } else {
      if (!rule) return quote("Tariff for this vehicle and trip type is not published yet");
      if (!distanceKm) return quote("We need to confirm the route distance for this trip");
      taxPercent = rule.tax_percent;
      extraKmRate = rule.extra_km_rate;
      extraHourRate = rule.extra_hour_rate;

      if (j.tripType === "round_trip") {
        const days = tripDays(j.pickupAt, j.returnAt);
        const travelKm = distanceKm * 2;
        const minKm = days * rule.min_km_per_day;
        const chargeKm = Math.max(travelKm, minKm);
        includedKm = chargeKm;
        lines.push({
          label: `Distance charge (${chargeKm} km)`,
          formula:
            chargeKm === minKm && minKm > travelKm
              ? `Minimum ${rule.min_km_per_day} km/day × ${days} day${days > 1 ? "s" : ""} × ${rupee(rule.per_km)}/km`
              : `${distanceKm} km × 2 ways × ${rupee(rule.per_km)}/km`,
          amount: round(chargeKm * rule.per_km),
        });
        if (rule.driver_allowance_per_day > 0) {
          lines.push({
            label: "Driver allowance",
            formula: `${rupee(rule.driver_allowance_per_day)} × ${days} day${days > 1 ? "s" : ""}`,
            amount: round(rule.driver_allowance_per_day * days),
          });
          inclusions.push("Driver allowance");
        }
        const nights = days - 1;
        if (nights > 0 && rule.night_allowance > 0) {
          lines.push({
            label: "Driver night allowance",
            formula: `${rupee(rule.night_allowance)} × ${nights} night${nights > 1 ? "s" : ""}`,
            amount: round(rule.night_allowance * nights),
          });
          inclusions.push("Driver night allowance");
        }
        notes.push(`Includes ${chargeKm} km. Extra km beyond this are charged${extraKmRate ? ` at ${rupee(extraKmRate)}/km` : " as per tariff"}.`);
      } else {
        const chargeKm = Math.max(distanceKm, rule.min_km_one_way);
        includedKm = chargeKm;
        lines.push({
          label: `Distance charge (${chargeKm} km)`,
          formula:
            chargeKm > distanceKm
              ? `Minimum ${rule.min_km_one_way} km × ${rupee(rule.per_km)}/km`
              : `${distanceKm} km × ${rupee(rule.per_km)}/km`,
          amount: round(chargeKm * rule.per_km),
        });
        if (rule.driver_allowance_per_day > 0) {
          lines.push({ label: "Driver allowance", formula: "1 day", amount: round(rule.driver_allowance_per_day) });
          inclusions.push("Driver allowance");
        }
      }
    }

    const permitAmount = route?.permit_charge || findPermit(pricing.permits, modelId, j.destination.label)?.amount || 0;
    if (permitAmount > 0) {
      lines.push({ label: "Interstate permit", amount: round(permitAmount) });
      inclusions.push("Interstate permit");
    }
    if (route?.toll_included) inclusions.push("Toll charges");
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
    const fare = pickEffective(
      pricing.airportFares.filter(
        (f) => f.model_id === modelId && f.airport_code === j.airportCode && f.direction === j.direction,
      ),
      onDate,
    );
    if (!fare) return quote("We confirm airport transfer prices once we know your exact pickup or drop place");
    refs.airportFareId = fare.id;
    lines.push({ label: j.direction === "pickup" ? "Airport pickup transfer" : "Airport drop transfer", amount: fare.price });
    taxPercent = fare.tax_percent;
    includedKm = fare.included_km || null;
    extraKmRate = fare.extra_km_rate;
    if (fare.included_km) {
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
    inclusions: [...new Set(inclusions)],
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
