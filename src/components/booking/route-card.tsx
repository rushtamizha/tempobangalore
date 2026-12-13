import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Journey, Place } from "@/modules/bookings/schemas";
import type { RoadRoute } from "@/modules/fares/distance";
import { TABLE_DISTANCE_NOTE } from "@/modules/fares/road-table";
import { RouteMap } from "./route-map";

const list = new Intl.ListFormat("en-IN", { type: "conjunction" });

/** "6 hr 10 min" */
const driveTime = (minutes: number) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");

/** The trip in Google Maps, for directions and live traffic. */
function directionsLink(from: Place, to: Place) {
  const q = new URLSearchParams({ api: "1", origin: from.label, destination: to.label, travelmode: "driving" });
  if (from.placeId) q.set("origin_place_id", from.placeId);
  if (to.placeId) q.set("destination_place_id", to.placeId);
  return `https://www.google.com/maps/dir/?${q}`;
}

/**
 * The road an outstation fare is worked out from: a map with the route drawn on it, the distance one way, and what
 * the fare leaves out. Nothing for local and airport trips, or when the distance isn't known yet.
 * `compact` (the review page, where the fare breakdown says the rest) keeps the map, the distance and the towns.
 */
export function RouteCard({ journey: j, route, compact, className }: { journey: Journey; route: RoadRoute | null; compact?: boolean; className?: string }) {
  if (!route || !(j.tripType === "round_trip" || j.tripType === "one_way")) return null;
  const about = route.source === "table";
  const via = route.stops.slice(1, -1).filter((t) => t.main).map((t) => t.name);
  return (
    <section className={cn("card overflow-hidden", className)} aria-label="Your route">
      <div className="border-b border-line bg-surface empty:hidden"><RouteMap route={route} label={`Map of the road from ${j.pickup.label} to ${j.destination.label}`} /></div>
      <div className="p-5 text-sm">
        <p className="font-display text-2xl leading-tight font-extrabold tracking-tight text-ink">
          {about && "About "}{route.km} km <span className="font-sans text-sm font-medium tracking-normal text-muted">by road, one way</span>
        </p>
        {route.minutes && <p className="mt-1 text-muted">{driveTime(route.minutes)} of driving, without stops</p>}
        {via.length > 0 && <p className="mt-1 text-muted">Via {list.format(via)}</p>}
        {!compact && (
          <div className="mt-4 space-y-2 border-t border-line pt-4">
            <p className="text-ink">Every fare covers the road to your destination and back.</p>
            <p className="text-muted"><span className="font-semibold text-ink">Not included:</span> driver bata, toll, parking and state permit</p>
            {about && <p className="text-xs text-muted">{TABLE_DISTANCE_NOTE}</p>}
          </div>
        )}
        <a href={directionsLink(j.pickup, j.destination)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700">
          Open in Google Maps <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}
