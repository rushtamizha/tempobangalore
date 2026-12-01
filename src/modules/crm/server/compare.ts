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

/**
 * Price one trip on every vendor's rate card with the same fare engine the website uses, so the numbers line up
 * with the customer tariff. Vendor rates have no GST added here; the comparison is cost before tax.
 */
export async function compareVendorRates(input: { modelId: string; serviceType: ServiceType; trip: TripForm; distanceKm: number | null }) {
  const db = serviceClient();
  const journey = journeyFromTrip(input.serviceType, input.trip) as unknown as Journey;
  const { data: rates } = await db.from("vendor_rates")
    .select("*, vendor:vendors(id, name, phone, is_active)")
    .eq("model_id", input.modelId).eq("trip_type", journey.tripType).eq("is_active", true);
  const byVendor = new Map<string, { vendor: { id: string; name: string; phone: string | null }; rates: Record<string, any>[] }>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const r of rates ?? []) {
    if (!r.vendor?.is_active) continue;
    const entry = byVendor.get(r.vendor_id) ?? { vendor: r.vendor, rates: [] as Record<string, any>[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
    entry.rates.push(r);
    byVendor.set(r.vendor_id, entry);
  }
  const base = (r: Record<string, unknown>) => ({ id: String(r.id), effective_from: String(r.effective_from), effective_to: (r.effective_to as string) ?? null, is_active: true, model_id: input.modelId, tax_percent: 0 });
  const rows: CompareRow[] = [];
  for (const { vendor, rates: rs } of byVendor.values()) {
    const pricing: PricingData = {
      routeFares: [], permits: [], discounts: [],
      fareRules: rs.filter((r) => r.trip_type === "round_trip" || r.trip_type === "one_way").map((r) => ({
        ...base(r), trip_type: r.trip_type, per_km: num(r.per_km), min_km_per_day: num(r.min_km_per_day), min_km_one_way: num(r.min_km_one_way),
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
    const fare = calculateFare({ journey, modelId: input.modelId, pricing, distanceKm: input.distanceKm });
    rows.push(fare.kind === "priced"
      ? { vendorId: vendor.id, vendor: vendor.name, phone: vendor.phone, cost: fare.subtotal, detail: fare.lines.map((l) => l.formula ? `${l.label}: ${l.formula}` : l.label).join(" · "), reason: null }
      : { vendorId: vendor.id, vendor: vendor.name, phone: vendor.phone, cost: null, detail: "", reason: fare.reason });
  }
  rows.sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity));
  // Our own published tariff for the same trip, to show the margin.
  const ours = calculateFare({ journey, modelId: input.modelId, pricing: await getPricing(), distanceKm: input.distanceKm });
  const tariff = ours.kind === "priced" ? { beforeTax: ours.taxableAmount, total: ours.total } : null;
  return { rows, tariff, tripType: journey.tripType };
}
