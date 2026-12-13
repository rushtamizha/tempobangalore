import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MapName, mapGround } from "@/components/booking/route-map";
import { cn } from "@/lib/utils";
import { bookingHref } from "@/modules/cms/blog-blocks";
import { tableRoute, type Town } from "@/modules/fares/road-table";
import { fitView, placeAt, placeLabels, smoothLine, type XY } from "@/modules/fares/route-map";

/** One place in every direction out of Bengaluru, as people type it in the booking form. */
const PLACES = ["Mysuru", "Coorg", "Ooty", "Tirupati", "Chennai", "Hampi", "Pondicherry", "Munnar", "Goa"];
const TRIPS = PLACES.flatMap((name) => { const r = tableRoute("Bengaluru", name); return r ? [{ name, ...r }] : []; });

const SIZES = [
  { key: "narrow", width: 380, height: 430, pad: 34, text: 12, shown: "sm:hidden" },
  { key: "wide", width: 720, height: 560, pad: 56, text: 14, shown: "max-sm:hidden" },
] as const;

const end = (stops: Town[]) => stops[stops.length - 1]!;

/** The roads from Bengaluru to a place in each direction, drawn on our own map. */
function Roads({ size }: { size: (typeof SIZES)[number] }) {
  const view = fitView(TRIPS.flatMap((t) => t.stops), size.width, size.height, size.pad);
  const { ground } = mapGround(view, TRIPS.map((t) => t.stops));
  const lines = TRIPS.map((t) => ({ name: t.name, ...smoothLine(t.stops.map((s) => placeAt(view, s))) }));
  const home = placeAt(view, TRIPS[0]!.stops[0]!);
  const labels = placeLabels([
    { text: "Bengaluru", at: home, strong: true },
    ...TRIPS.map((t) => ({ text: t.name, at: placeAt(view, end(t.stops)), strong: true })),
  ], view, lines.flatMap((l): XY[] => l.along), size.text);
  return (
    <svg viewBox={`0 0 ${size.width} ${size.height}`} className={cn("block h-auto w-full", size.shown)} role="img" aria-label={`Map of the roads from Bengaluru to ${PLACES.slice(0, -1).join(", ")} and ${PLACES.at(-1)}`}>
      {ground}
      {lines.map((l) => <path key={l.name} d={l.d} fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />)}
      {lines.map((l) => <path key={l.name} d={l.d} pathLength={1} className="route-line" fill="none" stroke="var(--color-brand-600)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />)}
      {TRIPS.map((t) => { const [x, y] = placeAt(view, end(t.stops)); return <circle key={t.name} cx={x} cy={y} r={5} fill="#fff" stroke="var(--pin-drop)" strokeWidth={3} />; })}
      <circle cx={home[0]} cy={home[1]} r={10} fill="#fff" />
      <circle cx={home[0]} cy={home[1]} r={7} fill="var(--pin-pickup)" />
      <circle cx={home[0]} cy={home[1]} r={2.4} fill="#fff" />
      {labels.map((l) => <MapName key={l.text} label={l} size={size.text} />)}
    </svg>
  );
}

/** Places groups travel to, on a map and as a list with the road distance. Each opens the booking form filled in. */
export function Destinations() {
  return (
    <div className="grid grid-cols-1 overflow-clip rounded-3xl border border-line bg-white lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="route-scroll flex flex-col justify-center border-b border-line bg-[#f3f6fa] lg:border-r lg:border-b-0">
        {SIZES.map((s) => <Roads key={s.key} size={s} />)}
      </div>
      <ul className="flex flex-col justify-center divide-y divide-line p-2 sm:p-4">
        {[...TRIPS].sort((a, b) => a.km - b.km).map((t) => (
          <li key={t.name}>
            <Link href={bookingHref(t.name)} className="group flex min-h-12 items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition-colors hover:bg-brand-50">
              <span className="font-semibold text-ink">{t.name}</span>
              <span className="flex items-center gap-3 text-sm text-muted tabular-nums">
                {t.km} km <ArrowUpRight className="size-4 text-brand-500 transition-transform duration-300 group-hover:rotate-45" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
