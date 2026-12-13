import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { getPricing } from "@/modules/content/queries";
import type { Journey } from "@/modules/bookings/schemas";
import { calculateFare, type PricingData } from "@/modules/fares/engine";
import { journeyFromTrip, type ServiceType, type TripForm } from "../shared";
import { num } from "./common";

export interface CompareRow {
  vendorId: string;
  vendor: string;
  phone: string | null;
  cost: number | null; // what the vendor charges for this trip, before tax
  detail: string;
  reason: string | null; // why there is no price
}

/** The saved prices a trip goes by. Every outstation trip goes by the outstation price, old one-way bookings too. */
const priceTrip = (j: Journey) => (j.tripType === "one_way" ? "round_trip" : j.tripType);

/**
 * Price one trip on every vendor's rate card with the same fare engine the website uses, so the numbers line up
 * with the customer tariff. Vendor rates have no GST added here; the comparison is cost before tax. The driver's
 * allowances are part of what a vendor charges us, so they count here, though customers pay them on the trip.
 */
export async function compareVendorRates(input: { modelId: string; serviceType: ServiceType; trip: TripForm; distanceKm: number | null }) {
  const db = serviceClient();
  const journey = journeyFromTrip(input.serviceType, input.trip) as unknown as Journey;
  const { data: rates } = await db.from("vendor_rates")
    .select("*, vendor:vendors(id, name, phone, is_active)")
    .eq("model_id", input.modelId).eq("trip_type", priceTrip(journey)).eq("is_active", true);
  const byVendor = new Map<string, { vendor: { id: string; name: string; phone: string | null }; rates: Record<string, any>[] }>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const r of rates ?? []) {
    if (!r.vendor?.is_active) continue;
    const entry = byVendor.get(r.vendor_id) ?? { vendor: r.vendor, rates: [] as Record<string, any>[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
    entry.rates.push(r);
    byVendor.set(r.vendor_id, entry);
  }
  const rows: CompareRow[] = [];
  for (const { vendor, rates: rs } of byVendor.values()) {
    const price = priceOnRates(rs, { journey, modelId: input.modelId, distanceKm: input.distanceKm }, (r) => ({ effective_from: String(r.effective_from), effective_to: (r.effective_to as string) ?? null }));
    rows.push({ vendorId: vendor.id, vendor: vendor.name, phone: vendor.phone, ...price });
  }
  rows.sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity));
  // Our own published tariff for the same trip, with the same allowances counted, to show the margin.
  const ours = calculateFare({ journey, modelId: input.modelId, pricing: await getPricing(), distanceKm: input.distanceKm, allowances: "included" });
  const tariff = ours.kind === "priced" ? { beforeTax: ours.taxableAmount, total: ours.total } : null;
  return { rows, tariff, tripType: journey.tripType };
}

type RateRow = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped Supabase rows

/** One supplier's saved prices for a trip, through the website's fare engine: the cost before tax, or why there is none. */
function priceOnRates(rs: RateRow[], input: { journey: Journey; modelId: string; distanceKm: number | null }, dates: (r: RateRow) => { effective_from: string; effective_to: string | null }) {
  const { journey } = input;
  const base = (r: RateRow) => ({ id: String(r.id), ...dates(r), is_active: true, model_id: input.modelId, tax_percent: 0 });
  const pricing: PricingData = {
    routeFares: [], permits: [], discounts: [],
    fareRules: rs.filter((r) => r.trip_type === "round_trip").map((r) => ({
      ...base(r), trip_type: "round_trip" as const, per_km: num(r.per_km), min_km_per_day: num(r.min_km_per_day),
      driver_allowance_per_day: num(r.driver_allowance_per_day), night_allowance: num(r.night_allowance),
      extra_km_rate: r.extra_km_rate == null ? null : num(r.extra_km_rate), extra_hour_rate: r.extra_hour_rate == null ? null : num(r.extra_hour_rate),
    })),
    localPackages: rs.filter((r) => r.trip_type === "local" && r.package_price != null).map((r) => ({
      ...base(r), label: r.package_label ?? `${r.package_hours} hrs / ${r.package_km} km`, hours: num(r.package_hours), km: num(r.package_km), price: num(r.package_price),
      extra_km_rate: r.extra_km_rate == null ? null : num(r.extra_km_rate), extra_hour_rate: r.extra_hour_rate == null ? null : num(r.extra_hour_rate),
    })),
    airportFares: rs.filter((r) => r.trip_type === "airport" && r.airport_price != null).flatMap((r) => (["pickup", "drop"] as const).map((direction) => ({
      ...base(r), id: `${r.id}-${direction}`, airport_code: journey.tripType === "airport" ? journey.airportCode : "", direction,
      price: num(r.airport_price), included_km: num(r.airport_included_km), extra_km_rate: r.extra_km_rate == null ? null : num(r.extra_km_rate),
    }))),
  };
  const fare = calculateFare({ journey, modelId: input.modelId, pricing, distanceKm: input.distanceKm, allowances: "included" });
  return fare.kind === "priced"
    ? { cost: fare.subtotal, detail: fare.lines.map((l) => l.formula ? `${l.label}: ${l.formula}` : l.label).join(" · "), reason: null }
    : { cost: null, detail: "", reason: fare.reason };
}

/**
 * What each of our own drivers would charge for this trip with each of their vehicles of this type, from the prices
 * on the driver's screen. Priced like vendor rates, before tax. Their prices have no start date, so a trip in the
 * past is priced on the current ones.
 */
export async function compareDriverRates(input: { modelId: string; serviceType: ServiceType; trip: TripForm; distanceKm: number | null }) {
  const db = serviceClient();
  const journey = journeyFromTrip(input.serviceType, input.trip) as unknown as Journey;
  const { data: rates } = await db.from("driver_rates").select("*, vehicle:vehicles!inner(model_id)")
    .eq("vehicle.model_id", input.modelId).eq("trip_type", priceTrip(journey)).eq("is_active", true);
  const byVehicle = new Map<string, RateRow[]>();
  for (const r of rates ?? []) byVehicle.set(`${r.driver_id}:${r.vehicle_id}`, [...(byVehicle.get(`${r.driver_id}:${r.vehicle_id}`) ?? []), r]);
  return [...byVehicle.values()].map((rs) => ({
    driverId: String(rs[0]!.driver_id), vehicleId: String(rs[0]!.vehicle_id),
    ...priceOnRates(rs, { journey, modelId: input.modelId, distanceKm: input.distanceKm }, () => ({ effective_from: "2000-01-01", effective_to: null })),
  }));
}
