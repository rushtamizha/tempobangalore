import "server-only";
import { unstable_cache } from "next/cache";
import { env } from "@/lib/env";
import type { Place } from "@/modules/bookings/schemas";
import { tableRoute, type Town } from "./road-table";

/** The road between two places: the fare is worked out from it and the route map draws it. */
export interface RoadRoute {
  /** One way, from the pickup to the destination. */
  km: number;
  /** Drive time, known only from Google. */
  minutes: number | null;
  source: "google" | "table";
  /** Google's route line, encoded. Google allows it on a Google map only, never on our own drawing. */
  line: string | null;
  /** The towns on the way, from the built-in table, for our own drawing. */
  stops: Town[];
}

type Measured = Pick<RoadRoute, "km" | "minutes" | "line">;

const toParam = (p: Place) => (p.lat !== undefined && p.lng !== undefined ? `${p.lat},${p.lng}` : p.placeId ? `place_id:${p.placeId}` : p.label);

/** Google refused the key or the service isn't turned on. Asking again for every visitor would only slow them down. */
class Denied extends Error {}
const PAUSE_MS = 10 * 60_000;

/** Routes API: distance, drive time and the line of the road. */
async function fromRoutesApi(from: string, to: string, key: string): Promise<Measured | null> {
  const point = (p: string) => {
    if (p.startsWith("place_id:")) return { placeId: p.slice(9) };
    const at = /^(-?[\d.]+),(-?[\d.]+)$/.exec(p);
    return at ? { location: { latLng: { latitude: Number(at[1]), longitude: Number(at[2]) } } } : { address: p };
  };
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    signal: AbortSignal.timeout(4000),
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline" },
    body: JSON.stringify({ origin: point(from), destination: point(to), travelMode: "DRIVE", regionCode: "in", units: "METRIC", polylineQuality: "OVERVIEW" }),
  });
  if (res.status === 401 || res.status === 403) throw new Denied();
  if (!res.ok) return null;
  const route = ((await res.json()) as { routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[] }).routes?.[0];
  if (!route?.distanceMeters) return null;
  return { km: Math.round(route.distanceMeters / 1000), minutes: Math.round(parseInt(route.duration ?? "", 10) / 60) || null, line: route.polyline?.encodedPolyline || null };
}

/** The older Distance Matrix API, for a key that only has that one: distance and drive time, no line. */
async function fromDistanceMatrix(from: string, to: string, key: string): Promise<Measured | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/distancematrix/json");
  url.search = new URLSearchParams({ origins: from, destinations: to, units: "metric", region: "in", key }).toString();
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
  const json = (await res.json()) as { status?: string; rows?: { elements?: { status: string; distance?: { value: number }; duration?: { value: number } }[] }[] };
  if (json.status === "REQUEST_DENIED") throw new Denied();
  const el = json.rows?.[0]?.elements?.[0];
  if (el?.status !== "OK" || !el.distance) return null;
  return { km: Math.round(el.distance.value / 1000), minutes: el.duration ? Math.round(el.duration.value / 60) : null, line: null };
}

const SERVICES = [{ ask: fromRoutesApi, pausedUntil: 0 }, { ask: fromDistanceMatrix, pausedUntil: 0 }];

/** Google's answer, kept for 30 days. A failure is thrown, because unstable_cache would keep a null just as long. */
const askGoogle = unstable_cache(
  async (from: string, to: string): Promise<Measured> => {
    for (const service of SERVICES) {
      if (Date.now() < service.pausedUntil) continue;
      try {
        const found = await service.ask(from, to, env.GOOGLE_MAPS_SERVER_KEY!);
        if (found && found.km > 0) return found;
      } catch (e) {
        if (e instanceof Denied) service.pausedUntil = Date.now() + PAUSE_MS;
      }
    }
    throw new Error("Google could not measure this trip");
  },
  ["road-route"],
  { revalidate: 60 * 60 * 24 * 30 },
);

/**
 * The road route for an outstation trip. Google when it can measure the trip and draw it, otherwise the built-in
 * table of common destinations. Null when neither knows the trip: the team then confirms the distance.
 *
 * Google's distance and our own drawing never appear together (Google's terms), so a trip the table knows comes from
 * the table until both Maps keys work: the server one for the road and the browser one for the map.
 */
export async function roadRoute(from: Place, to: Place): Promise<RoadRoute | null> {
  const known = tableRoute(from.label, to.label);
  const table: RoadRoute | null = known && { km: known.km, minutes: null, source: "table", line: null, stops: known.stops };
  if (!env.GOOGLE_MAPS_SERVER_KEY || (table && !process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY)) return table;
  const google = await askGoogle(toParam(from), toParam(to)).catch(() => null);
  return google && (google.line || !table) ? { ...google, source: "google", stops: [] } : table;
}

/**
 * The road between the airport and a customer's place, for an airport transfer priced by km range. Google only: the
 * built-in table measures from the city centre, which is far from the airport. Null when Google can't measure it.
 */
export async function airportRoad(from: Place, to: Place): Promise<RoadRoute | null> {
  if (!env.GOOGLE_MAPS_SERVER_KEY) return null;
  const google = await askGoogle(toParam(from), toParam(to)).catch(() => null);
  return google && { ...google, source: "google", stops: [] };
}
