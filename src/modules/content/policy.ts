import type { Category, VehicleModel } from "./types";

/**
 * The free cancellation period and the most a late cancellation costs, read from the cancellation terms in
 * Admin → Settings, so the timeline on the Cancellation Policy page always agrees with them. Null when the terms are
 * written another way; pages then show only the terms themselves.
 */
export function cancellationRule(terms: string): { hours: number; charge: string } | null {
  const hours = terms.match(/free cancellation up to (\d{1,3}) hours? before pick-?up/i)?.[1];
  if (!hours) return null;
  const charge = terms.match(new RegExp(`within ${hours} hours?[^.]*?\\bup to ([^.]+)\\.`, "i"))?.[1];
  return charge ? { hours: Number(hours), charge: charge.trim() } : null;
}

/** The smallest and largest number of seats on offer, from the vehicles and from the seat range of each vehicle type. */
export function seatSpan(categories: Pick<Category, "seat_range">[], models: Pick<VehicleModel, "seats" | "availability">[]): [number, number] | null {
  const seats = [
    ...models.filter((m) => m.availability !== "hidden").map((m) => m.seats),
    // "45+1" is 45 passengers and a seat for the driver.
    ...categories.flatMap((c) => (c.seat_range?.replace(/\+\s*\d+/g, "").match(/\d+/g) ?? []).map(Number)),
  ].filter((n) => n > 0);
  return seats.length ? [Math.min(...seats), Math.max(...seats)] : null;
}

/** "9-19" as "9–19 seats". A range written out in words stays as it is. */
export const seatsText = (range: string) => (/^[\d\s–-]+$/.test(range) ? `${range.trim().replace(/\s*[–-]\s*/g, "–")} seats` : range);
