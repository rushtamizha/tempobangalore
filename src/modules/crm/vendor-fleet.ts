import { rupees } from "./shared";

/*
 * A vendor's vehicles grouped by vehicle type: the number plates of that type, its photos and what the vendor
 * charges for each kind of trip. One card per type in the vendor form. Stored as rows in vehicles (plates),
 * vendor_rates (one row per trip, several for local packages) and vendor_models (photos).
 * Plain functions only, so the server page and the client form can both use them.
 */

export type Num = number | null;

export interface VendorPlate { id: string | null; registration_no: string; status: "active" | "maintenance" | "retired"; usedOnTrips?: boolean }
export interface RoundTripPrice { id: string | null; per_km: Num; min_km_per_day: Num; driver_allowance_per_day: Num; night_allowance: Num }
export interface OneWayPrice { id: string | null; per_km: Num; min_km_one_way: Num; driver_allowance_per_day: Num; extra_km_rate: Num }
export interface LocalPrice { id: string | null; package_hours: Num; package_km: Num; package_price: Num; extra_km_rate: Num; extra_hour_rate: Num }
export interface AirportPrice { id: string | null; airport_price: Num; airport_included_km: Num; extra_km_rate: Num }

/** What a supplier charges for each kind of trip: a vendor for a vehicle type, or one of our drivers for a vehicle. */
export interface TripPrices {
  round_trip: RoundTripPrice;
  one_way: OneWayPrice;
  local: LocalPrice[];
  airport: AirportPrice;
}

export interface FleetItem extends TripPrices {
  /** Client-side only: React key and open/closed state. Not saved. */
  key: string;
  model_id: string;
  vehicles: VendorPlate[];
  cover: string;
  photos: string[];
}

export const MAX_PHOTOS = 12;

export const blankRoundTrip = (): RoundTripPrice => ({ id: null, per_km: null, min_km_per_day: null, driver_allowance_per_day: null, night_allowance: null });
export const blankOneWay = (): OneWayPrice => ({ id: null, per_km: null, min_km_one_way: null, driver_allowance_per_day: null, extra_km_rate: null });
export const blankLocal = (hours: Num = null, km: Num = null): LocalPrice => ({ id: null, package_hours: hours, package_km: km, package_price: null, extra_km_rate: null, extra_hour_rate: null });
export const blankAirport = (): AirportPrice => ({ id: null, airport_price: null, airport_included_km: null, extra_km_rate: null });

export const blankPrices = (): TripPrices => ({ round_trip: blankRoundTrip(), one_way: blankOneWay(), local: [], airport: blankAirport() });

export const emptyFleetItem = (key: string, modelId = ""): FleetItem => ({
  key, model_id: modelId, vehicles: [], cover: "", photos: [], ...blankPrices(),
});

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */
const num = (x: unknown): Num => (x == null ? null : Number(x));
/** Defaults of 0 in the database read back as blank, so an unused field looks unused. */
const opt = (x: unknown): Num => (x == null || Number(x) === 0 ? null : Number(x));

/** Group stored rows into one card per vehicle type, in the order of `modelOrder` (the site's vehicle order). */
export function fleetFromRows(input: {
  modelOrder: string[];
  vehicles: { id: string; registration_no: string; model_id: string; status: VendorPlate["status"]; usedOnTrips: boolean }[];
  rates: any[];
  photos: { model_id: string; cover_url: string | null; photos: unknown }[];
}): FleetItem[] {
  const items = new Map<string, FleetItem>();
  const item = (modelId: string) => {
    let x = items.get(modelId);
    if (!x) { x = emptyFleetItem(`m-${modelId}`, modelId); items.set(modelId, x); }
    return x;
  };
  for (const v of input.vehicles) item(v.model_id).vehicles.push({ id: v.id, registration_no: v.registration_no, status: v.status, usedOnTrips: v.usedOnTrips });
  for (const r of input.rates) addPriceRow(item(r.model_id), r);
  for (const p of input.photos) {
    const x = item(p.model_id);
    x.cover = p.cover_url ?? "";
    x.photos = Array.isArray(p.photos) ? p.photos.filter((u): u is string => typeof u === "string") : [];
  }
  for (const x of items.values()) x.local.sort((a, b) => (a.package_hours ?? 0) - (b.package_hours ?? 0));
  const rank = (id: string) => { const i = input.modelOrder.indexOf(id); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  return [...items.values()].sort((a, b) => rank(a.model_id) - rank(b.model_id));
}

/** One stored price row (vendor_rates or driver_rates) onto its card. One price per trip for round trip, one way and
 * airport; if older data has two, the first one is used. */
function addPriceRow(x: TripPrices, r: any) {
  if (r.trip_type === "round_trip" && !x.round_trip.id) {
    x.round_trip = { id: r.id, per_km: num(r.per_km), min_km_per_day: opt(r.min_km_per_day), driver_allowance_per_day: opt(r.driver_allowance_per_day), night_allowance: opt(r.night_allowance) };
  } else if (r.trip_type === "one_way" && !x.one_way.id) {
    x.one_way = { id: r.id, per_km: num(r.per_km), min_km_one_way: opt(r.min_km_one_way), driver_allowance_per_day: opt(r.driver_allowance_per_day), extra_km_rate: num(r.extra_km_rate) };
  } else if (r.trip_type === "local") {
    x.local.push({ id: r.id, package_hours: num(r.package_hours), package_km: num(r.package_km), package_price: num(r.package_price), extra_km_rate: num(r.extra_km_rate), extra_hour_rate: num(r.extra_hour_rate) });
  } else if (r.trip_type === "airport" && !x.airport.id) {
    x.airport = { id: r.id, airport_price: num(r.airport_price), airport_included_km: opt(r.airport_included_km), extra_km_rate: num(r.extra_km_rate) };
  }
}

/** The prices in stored rows for one vehicle (an own driver's), local packages from shortest to longest. */
export function pricesFromRows(rows: any[]): TripPrices {
  const x = blankPrices();
  for (const r of rows) addPriceRow(x, r);
  x.local.sort((a, b) => (a.package_hours ?? 0) - (b.package_hours ?? 0));
  return x;
}

const priced = (x: Num) => x != null && x > 0;
const money = (x: Num) => rupees(x ?? 0);

/** Short price lines for a card, e.g. "Round trip ₹22/km", "Local 8 hrs / 80 km ₹3,500", "Airport ₹1,800". */
export function priceLines(x: TripPrices): string[] {
  const lines: string[] = [];
  if (priced(x.round_trip.per_km)) lines.push(`Round trip ${money(x.round_trip.per_km)}/km`);
  if (priced(x.one_way.per_km)) lines.push(`One way ${money(x.one_way.per_km)}/km`);
  const local = x.local.filter((p) => priced(p.package_price));
  if (local.length === 1) lines.push(`Local ${local[0]!.package_hours ?? "?"} hrs / ${local[0]!.package_km ?? "?"} km ${money(local[0]!.package_price)}`);
  else if (local.length > 1) lines.push(`${local.length} local packages`);
  if (priced(x.airport.airport_price)) lines.push(`Airport ${money(x.airport.airport_price)}`);
  return lines;
}

/** How many of the four kinds of trip have a price. */
export function tripsPriced(x: TripPrices) {
  return [priced(x.round_trip.per_km), priced(x.one_way.per_km), x.local.some((p) => priced(p.package_price)), priced(x.airport.airport_price)].filter(Boolean).length;
}
