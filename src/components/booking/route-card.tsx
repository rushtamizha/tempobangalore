import Link from "next/link";
import { Clock, ExternalLink, MapPin, Plane } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Journey, Place } from "@/modules/bookings/schemas";
import type { RoadRoute } from "@/modules/fares/distance";
import { inBengaluru, TABLE_DISTANCE_NOTE } from "@/modules/fares/road-table";
import { RouteMap } from "./route-map";

const list = new Intl.ListFormat("en-IN", { type: "conjunction" });

/** A trip with a destination: outstation, and one way from when the site still offered it. */
type RoadTrip = Extract<Journey, { destination: Place }>;

/** "6 hr 10 min" */
const driveTime = (minutes: number) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");

/** The trip in Google Maps, for directions and live traffic. */
function directionsLink(from: Place, to: Place) {
  const q = new URLSearchParams({ api: "1", origin: from.label, destination: to.label, travelmode: "driving" });
  if (from.placeId) q.set("origin_place_id", from.placeId);
  if (to.placeId) q.set("destination_place_id", to.placeId);
  return `https://www.google.com/maps/dir/?${q}`;
}

const GoogleMapsLink = ({ journey: j }: { journey: RoadTrip }) => (
  <a href={directionsLink(j.pickup, j.destination)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700">
    Open in Google Maps <ExternalLink className="size-3.5" aria-hidden />
  </a>
);

const Extras = ({ permitInFare = false }: { permitInFare?: boolean }) => (
  <div className="mt-4 space-y-2 border-t border-line pt-4">
    <p className="text-ink">Every fare covers the road to your destination and back.{permitInFare && " The state permit is in the fare."}</p>
    <p className="text-muted"><span className="font-semibold text-ink">Not included:</span> {permitInFare ? "driver bata, toll and parking" : "driver bata, toll, parking and state permit"}</p>
  </div>
);

/**
 * The road an outstation fare is worked out from: a map with the route drawn on it, the distance one way, and what
 * the fare leaves out. When the road couldn't be measured, the two places and what happens next instead.
 * Nothing for local and airport trips. `compact` (the review page, where the fare breakdown says the rest) keeps the
 * map, the distance and the towns.
 */
export function RouteCard({ journey: j, route, compact, permitInFare, className }: { journey: Journey; route: RoadRoute | null; compact?: boolean; permitInFare?: boolean; className?: string }) {
  if (!(j.tripType === "round_trip" || j.tripType === "one_way")) return null;
  if (!route) return <UnmeasuredRoute journey={j} compact={compact} className={className} />;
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
        {!compact && <Extras permitInFare={permitInFare} />}
        {!compact && about && <p className="mt-2 text-xs text-muted">{TABLE_DISTANCE_NOTE}</p>}
        <GoogleMapsLink journey={j} />
      </div>
    </section>
  );
}

/**
 * An outstation trip whose road we couldn't measure: both places, and how the fare gets confirmed. A trip with both
 * ends inside Bengaluru is pointed to a local trip or an airport transfer, which suit it.
 */
function UnmeasuredRoute({ journey: j, compact, className }: { journey: RoadTrip; compact?: boolean; className?: string }) {
  const local = inBengaluru(j.pickup.label) && inBengaluru(j.destination.label);
  const stops = [
    { name: "Pickup", place: j.pickup.label, pin: "text-[color:var(--pin-pickup)]" },
    { name: "Destination", place: j.destination.label, pin: "text-[color:var(--pin-drop)]" },
  ];
  return (
    <section className={cn("card overflow-hidden", className)} aria-label="Your route">
      <ol className="relative space-y-4 border-b border-line bg-surface p-5 text-sm">
        <span aria-hidden className="absolute top-9 bottom-9 left-[1.6rem] border-l-2 border-dashed border-line" />
        {stops.map((s) => (
          <li key={s.name} className="relative flex items-start gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white ring-1 ring-line"><MapPin className={cn("size-3.5", s.pin)} aria-hidden /></span>
            <span className="min-w-0"><span className="block text-xs text-muted">{s.name}</span><span className="block font-semibold break-words text-ink">{s.place}</span></span>
          </li>
        ))}
      </ol>
      <div className="p-5 text-sm">
        {local ? (
          <>
            <p className="font-display text-lg leading-snug font-bold text-ink">Both places are in Bengaluru</p>
            <p className="mt-1 text-muted">Book a local trip, a package of hours and km, or an airport transfer if you are going to or from the airport.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/book?trip=local" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 font-semibold text-ink hover:border-brand-300 hover:text-brand-700"><Clock className="size-4" aria-hidden />Local trip</Link>
              <Link href="/book?trip=airport" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 font-semibold text-ink hover:border-brand-300 hover:text-brand-700"><Plane className="size-4" aria-hidden />Airport</Link>
            </div>
          </>
        ) : (
          <>
            <p className="font-display text-lg leading-snug font-bold text-ink">We confirm the distance</p>
            <p className="mt-1 text-muted">We could not measure this road automatically. Our team checks it and confirms your fare when we reply to your request.</p>
            {!compact && <Extras />}
          </>
        )}
        <GoogleMapsLink journey={j} />
      </div>
    </section>
  );
}
