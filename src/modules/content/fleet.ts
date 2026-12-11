import type { Category, VehicleModel } from "./types";

/*
 * The website lists every published category (the public client returns no others), in the order set in Admin →
 * Vehicle Categories. A category with no vehicle on the site yet still shows: its own seat range, fares on request,
 * and the booking forms take trip enquiries for it. Admin → Our vehicles names the ones waiting for a vehicle.
 */

type ModelOnSite = Pick<VehicleModel, "category_id" | "availability">;

/** The vehicles of a category that the website shows: every one that isn't Hidden. */
export function shownModels<M extends ModelOnSite>(category: Pick<Category, "id">, models: M[]): M[] {
  return models.filter((m) => m.category_id === category.id && m.availability !== "hidden");
}

/** A category with no vehicle on the site yet: the website gives its fares on request. */
export function faresOnRequest(category: Pick<Category, "id">, models: ModelOnSite[]): boolean {
  return shownModels(category, models).length === 0;
}

/**
 * Group sizes the booking forms offer for a category: the seats of its vehicles, or, for a category with no vehicle
 * on the site yet, the numbers in its seat range ("21+1, 25+1 & 33+1" gives 21, 25 and 33).
 */
export function seatOptions(category: Pick<Category, "id" | "seat_range">, models: (ModelOnSite & Pick<VehicleModel, "seats">)[]): number[] {
  const own = shownModels(category, models).map((m) => m.seats);
  const seats = own.length ? own : [...(category.seat_range ?? "").matchAll(/(\d+)\s*\+\s*1\b/g)].map((x) => Number(x[1]));
  return [...new Set(seats)].filter((n) => n >= 1 && n <= 80).sort((a, b) => a - b);
}
