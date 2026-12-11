import { istDate } from "@/lib/utils";
import { startingPrice, type PricingData } from "@/modules/fares/engine";
import { shownModels } from "./fleet";
import type { Category, VehicleModel } from "./types";

/**
 * Everything a vehicle-type card shows, worked out on the server from the live tariff. The card itself
 * (src/components/fleet/category-card.tsx) only draws it, so the home page can fetch more cards as plain data.
 */
export interface CategoryCardData {
  id: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  imageUrl: string | null;
  seatRange: string | null;
  /** Lowest outstation round-trip rate per km today, or null when no vehicle has one. */
  perKmFrom: number | null;
  /** Cheapest local package today. */
  localFrom: { label: string; price: number } | null;
  /** The category's vehicles on the website. None means its fares are given on request. */
  models: { id: string; slug: string; seats: number; isLuxury: boolean }[];
}

export function categoryCardData(category: Category, models: VehicleModel[], pricing: PricingData, today = istDate(new Date())): CategoryCardData {
  const inCat = shownModels(category, models);
  const prices = inCat.map((m) => startingPrice(m.id, pricing, today));
  const perKm = prices.map((p) => p.perKm).filter((n): n is number => n !== null);
  const local = prices.map((p) => p.localFrom).filter((x): x is NonNullable<typeof x> => x !== null).sort((a, b) => a.price - b.price)[0];
  const seats = inCat.map((m) => m.seats);
  return {
    id: category.id,
    slug: category.slug,
    name: category.name,
    shortDescription: category.short_description ?? null,
    imageUrl: category.image_url ?? null,
    seatRange: category.seat_range ?? (seats.length ? `${Math.min(...seats)} – ${Math.max(...seats)} seats` : null),
    perKmFrom: perKm.length ? Math.min(...perKm) : null,
    localFrom: local ? { label: local.label, price: local.price } : null,
    models: inCat.map((m) => ({ id: m.id, slug: m.slug, seats: m.seats, isLuxury: m.is_luxury })),
  };
}
