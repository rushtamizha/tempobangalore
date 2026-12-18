import Link from "next/link";
import { Equal, IndianRupee, Route, Ticket, X } from "lucide-react";
import { RouteMap } from "@/components/booking/route-map";
import { Button } from "@/components/ui/button";
import { cn, formatINR, istDate } from "@/lib/utils";
import { bookingHref } from "@/modules/cms/blog-blocks";
import type { VehicleModel } from "@/modules/content/types";
import { calculateFare, hasPermitLine, startingPrice, type PricingData } from "@/modules/fares/engine";
import { tableRoute } from "@/modules/fares/road-table";

const SUM = [
  { icon: Route, title: "Road distance", text: "To your destination and back" },
  { icon: IndianRupee, title: "Rate per km", text: "Of the vehicle you choose" },
  { icon: Ticket, title: "Your fare", text: "Before GST and trip costs" },
];

/** How an outstation fare is worked out, as a sum. */
export function FareSum() {
  return (
    <ol className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3" aria-label="Road distance to your destination and back, multiplied by the rate per km, equals your fare">
      {SUM.map(({ icon: Icon, title, text }, i) => {
        const last = i === SUM.length - 1;
        const Sign = i === 0 ? X : Equal;
        return (
          <li key={title} className="contents">
            <div className={cn("flex items-center gap-4 rounded-3xl p-5 sm:flex-col sm:items-start sm:p-6", last ? "bg-ink text-white" : "border border-line bg-white")}>
              <Icon className={cn("size-6 shrink-0", last ? "text-amber-300" : "text-brand-600")} aria-hidden />
              <div>
                <p className={cn("font-display text-xl leading-tight font-bold", !last && "text-ink")}>{title}</p>
                <p className={cn("mt-1 text-sm", last ? "text-white/70" : "text-muted")}>{text}</p>
              </div>
            </div>
            {!last && <span className="grid place-items-center text-muted" aria-hidden><Sign className="size-5" strokeWidth={2.5} /></span>}
          </li>
        );
      })}
    </ol>
  );
}

const TO = "Chennai";
/** The place as the search names it, so a permit set for the state applies to the example too. */
const TO_PLACE = "Chennai, Tamil Nadu";
const EXAMPLE = tableRoute("Bengaluru", TO)!;

/**
 * A real trip worked out with today's tariff: the road to Chennai on the map, and the fare in the first vehicle that has
 * a rate. Without one it shows the road and the sum, and no price.
 */
export function FareExample({ models, pricing }: { models: VehicleModel[]; pricing: PricingData }) {
  const today = istDate(new Date());
  const model = models.find((m) => m.availability !== "hidden" && startingPrice(m.id, pricing, today).perKm);
  const fare = model && calculateFare({
    journey: { tripType: "round_trip", pickup: { label: "Bengaluru" }, destination: { label: TO_PLACE }, pickupAt: `${today}T06:00`, returnAt: `${today}T22:00` },
    modelId: model.id, pricing: { ...pricing, discounts: [] }, distanceKm: EXAMPLE.km,
  });
  const line = fare?.kind === "priced" ? fare.lines[0] : undefined;
  const rows: [string, string, string?][] = [
    ["Road distance, one way", `${EXAMPLE.km} km`],
    ["Rate", model && line ? `${formatINR(startingPrice(model.id, pricing, today).perKm!)} a km` : "By vehicle", model && line ? model.name : undefined],
    ...(line ? [["Fare, there and back", formatINR(line.amount)] as [string, string]] : []),
    ...(fare?.kind === "priced" ? fare.lines.slice(1).map((l) => [l.label, formatINR(l.amount)] as [string, string]) : []),
    ...(fare?.kind === "priced" && fare.tax > 0 ? [[`GST (${fare.taxPercent}%)`, formatINR(fare.tax)] as [string, string]] : []),
  ];
  return (
    <div className="grid grid-cols-1 overflow-clip rounded-3xl border border-line bg-white lg:grid-cols-2">
      <div className="route-scroll flex flex-col justify-center border-b border-line bg-[#f3f6fa] lg:border-r lg:border-b-0">
        <RouteMap route={{ ...EXAMPLE, minutes: null, source: "table", line: null }} label={`Map of the road from Bengaluru to ${TO}`} />
      </div>
      <div className="flex flex-col p-5 sm:p-7">
        <h3 className="font-display text-xl font-bold text-ink">Bengaluru to {TO}</h3>
        <dl className="mt-3 divide-y divide-line text-[15px]">
          {rows.map(([label, value, note]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-muted">{label}{note && <span className="block text-sm">{note}</span>}</dt>
              <dd className="shrink-0 font-semibold text-ink tabular-nums">{value}</dd>
            </div>
          ))}
          {fare?.kind === "priced" && (
            <div className="flex items-baseline justify-between gap-4 pt-4 pb-1">
              <dt className="font-semibold text-ink">Total fare</dt>
              <dd className="font-display text-3xl font-extrabold tracking-tight text-ink tabular-nums">{formatINR(fare.total)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-muted">{hasPermitLine(fare) ? "Driver bata, toll and parking are paid on top." : "Driver bata, toll, parking and state permit are paid on top."}</p>
        <div className="mt-auto pt-5"><Button asChild size="sm"><Link href={bookingHref(TO)}>Try your own trip</Link></Button></div>
      </div>
    </div>
  );
}
