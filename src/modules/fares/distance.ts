import "server-only";
import { unstable_cache } from "next/cache";
import { env } from "@/lib/env";
import type { Place } from "@/modules/bookings/schemas";

const toParam = (p: Place) => (p.lat !== undefined && p.lng !== undefined ? `${p.lat},${p.lng}` : p.placeId ? `place_id:${p.placeId}` : p.label);

const lookup = unstable_cache(
  async (origin: string, destination: string): Promise<number | null> => {
    if (!env.GOOGLE_MAPS_SERVER_KEY) return null;
    const url = new URL("https://maps.googleapis.com/maps/api/distancematrix/json");
    url.search = new URLSearchParams({ origins: origin, destinations: destination, units: "metric", region: "in", key: env.GOOGLE_MAPS_SERVER_KEY }).toString();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const json = (await res.json()) as { rows?: { elements?: { status: string; distance?: { value: number } }[] }[] };
      const el = json.rows?.[0]?.elements?.[0];
      return el?.status === "OK" && el.distance ? Math.round(el.distance.value / 1000) : null;
    } catch {
      return null;
    }
  },
  ["distance"],
  { revalidate: 60 * 60 * 24 * 30 },
);

/**
 * One-way road distance (km) from a trusted server-side provider. Returns null when unavailable;
 * the fare engine then falls back to admin-verified route distances or a custom quote.
 */
export async function roadDistanceKm(from: Place, to: Place) {
  return lookup(toParam(from), toParam(to));
}
