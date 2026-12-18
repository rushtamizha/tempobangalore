import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TariffTable } from "@/components/cms/tariff-table";
import { HowItWorks } from "@/components/home/how-it-works";
import { ReviewsBand } from "@/components/home/reviews";
import { SmartImage } from "@/components/site/smart-image";
import { SectionHeading } from "@/components/ui/misc";
import { andList, cn, istDate } from "@/lib/utils";
import type { PageBlockOf } from "@/modules/content/page-blocks";
import { cancellationRule, seatsText } from "@/modules/content/policy";
import { getFleet, getPricing, getSettings, getTestimonials } from "@/modules/content/queries";
import { airportRangeLabel, permitStates, pickEffective, startingPrice } from "@/modules/fares/engine";
import { Destinations } from "./destinations-map";
import { FareExample, FareSum } from "./fare-example";
import { InAndOut } from "./parts";
import { VisitUs } from "./visit-us";

/*
 * The live parts of the company and policy pages (LIVE_PARTS in src/modules/content/page-blocks.ts). Each reads the
 * fleet, the prices or Settings when the page is drawn, so it always agrees with them.
 */

type Live = PageBlockOf<"live">;
const chip = "rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink tabular-nums";

/** The vehicles on the site and the rates in use today. */
async function fleetPrices() {
  const [{ models }, pricing] = await Promise.all([getFleet(), getPricing()]);
  const today = istDate(new Date());
  const shown = models.filter((m) => m.availability !== "hidden");
  const rules = shown.flatMap((m) => pickEffective(pricing.fareRules.filter((r) => r.model_id === m.id && r.trip_type === "round_trip"), today) ?? []);
  return { pricing, today, shown, rules };
}

async function FareSumPart() {
  const { rules } = await fleetPrices();
  return (
    <>
      <FareSum />
      {rules.some((r) => r.min_km_per_day > 0) && <p>Some vehicles have a minimum km for each day of the trip. When your route is shorter than that, the fare is worked out on the minimum.</p>}
    </>
  );
}

async function FareExamplePart() {
  const { shown, pricing } = await fleetPrices();
  return <FareExample models={shown} pricing={pricing} />;
}

async function FareCoversPart() {
  const [{ site }, { rules, pricing }] = await Promise.all([getSettings(), fleetPrices()]);
  // Settings lists what a fare includes. Driver bata is never part of an outstation fare, and the driver always is.
  const included = [...new Set(["Driver", ...site.defaultInclusions.filter((x) => !/bata|allowance/i.test(x))])];
  const permits = permitStates(pricing.permits);
  return (
    <>
      <InAndOut
        inside={included.map((name) => ({ name }))}
        outside={[
          { name: "Driver bata", note: "The driver's allowance for each day of the trip." },
          ...(rules.some((r) => r.night_allowance > 0) ? [{ name: "Driver night allowance", note: "For each night the driver is away with you." }] : []),
          { name: "Toll", note: "At the toll plazas on your route." },
          { name: "Parking", note: "Wherever the vehicle has to pay to park." },
          { name: "State permit", note: permits.length ? `When your route enters another state. The ${andList(permits)} permit is already in your fare.` : "When your route enters another state." },
          { name: "GST", note: "Where it applies. It has its own line in your fare." },
        ]}
      />
      <p>You pay toll, parking and {permits.length ? "any permit not in your fare" : "permits"} during the trip, or we add them to your final invoice.</p>
    </>
  );
}

async function LocalPackagesPart() {
  const { booking } = await getSettings();
  if (!booking.localPackages.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Local packages">
      {booking.localPackages.map((p) => <li key={p.label} className={chip}>{p.hours} hours, {p.km} km</li>)}
    </ul>
  );
}

async function AirportRangesPart() {
  const { pricing, today } = await fleetPrices();
  // The km ranges airport transfers are priced by, nearest first.
  const ranges = [...new Set(pricing.airportFares.filter((f) => f.price > 0 && f.included_km > 0 && pickEffective([f], today)).map((f) => f.included_km))].sort((a, b) => a - b);
  if (!ranges.length) return <p>Tell us the terminal, the time, and where in the city we pick you up or drop you. We check the route and reply with the price.</p>;
  return (
    <>
      <p>Airport pickups and drops are priced by the road distance between the airport and your place. Each vehicle has a price for each range of km, and a pickup costs the same as a drop.</p>
      <ul className="flex flex-wrap gap-2" aria-label="Km ranges">
        {ranges.map((km, i) => <li key={km} className={chip}>{airportRangeLabel(km, ranges[i - 1] ?? null)}</li>)}
      </ul>
      <p>For a place farther than {ranges.at(-1)} km from the airport, we reply with the price.</p>
    </>
  );
}

async function RatesPart() {
  const { shown, pricing, today } = await fleetPrices();
  const rated = shown.filter((m) => {
    const s = startingPrice(m.id, pricing, today);
    return s.perKm || s.localFrom;
  });
  return rated.length ? <TariffTable models={rated} pricing={pricing} /> : null;
}

/** The time from booking to pickup in two parts: the free one, and the one with a charge. */
function CancelTimeline({ hours, charge }: { hours: number; charge: string }) {
  const parts = [
    { from: "You book", title: "Free cancellation", text: `Until ${hours} hours before pickup`, bar: "bg-emerald-500", dot: "ring-emerald-500 bg-emerald-500" },
    { from: `${hours} hours before pickup`, title: `A charge of up to ${charge}`, text: "Until the pickup time", bar: "bg-amber-400", dot: "ring-amber-400 bg-amber-400" },
  ];
  return (
    <div className="rounded-3xl border border-line bg-white p-5 sm:p-8">
      <ol className="grid grid-cols-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto]">
        {parts.map((p) => (
          <li key={p.title} className="relative pb-9 pl-9 sm:pt-9 sm:pr-6 sm:pb-0 sm:pl-0">
            <span className={cn("absolute top-2 bottom-0 left-2 w-1 sm:top-2 sm:right-0 sm:bottom-auto sm:left-0 sm:h-1 sm:w-auto", p.bar)} aria-hidden />
            <span className={cn("absolute top-0 left-0 size-5 rounded-full border-4 border-white ring-2", p.dot)} aria-hidden />
            <p className="text-sm font-medium text-muted">{p.from}</p>
            <p className="mt-1 font-display text-xl leading-snug font-bold text-ink">{p.title}</p>
            <p className="mt-1 text-sm text-muted">{p.text}</p>
          </li>
        ))}
        <li className="relative pl-9 sm:pt-9 sm:pl-0">
          <span className="absolute top-0 left-0 size-5 rounded-full border-4 border-white bg-ink ring-2 ring-ink" aria-hidden />
          <p className="text-sm font-semibold text-ink">Pickup</p>
        </li>
      </ol>
    </div>
  );
}

async function CancelTimelinePart() {
  const { site } = await getSettings();
  const rule = cancellationRule(site.cancellationTerms);
  return rule ? <CancelTimeline hours={rule.hours} charge={rule.charge} /> : null;
}

/** The small line, title and text a full-width part shows above itself, when it has them. */
function BandHeading({ block, id, plain }: { block: Live; id: string; plain: (s: string) => string }) {
  if (!block.title) return null;
  return <SectionHeading eyebrow={plain(block.eyebrow) || undefined} title={<span id={id}>{plain(block.title)}</span>} subtitle={plain(block.text) || undefined} />;
}

async function FleetBand({ block, id, plain }: { block: Live; id: string; plain: (s: string) => string }) {
  const { categories } = await getFleet();
  return (
    <section className="section container-x" aria-labelledby={block.title ? id : undefined}>
      <BandHeading block={block} id={id} plain={plain} />
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <li key={c.id}>
            <Link href={`/fleet/${c.slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-3xl bg-ink">
              {c.image_url && <SmartImage src={c.image_url} alt={c.name} fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />}
              <span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" aria-hidden />
              <span className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 text-white">
                <span>
                  <span className="block font-display text-xl font-bold">{c.name}</span>
                  {c.seat_range && <span className="mt-0.5 block text-sm text-white/80">{seatsText(c.seat_range)}</span>}
                </span>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur transition-colors group-hover:bg-white group-hover:text-ink" aria-hidden><ArrowUpRight className="size-5" /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function VisitBand({ block, id, plain }: { block: Live; id: string; plain: (s: string) => string }) {
  const { site } = await getSettings();
  return (
    <section className="container-x pb-8" aria-labelledby={block.title ? id : undefined}>
      {block.title ? (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <BandHeading block={block} id={id} plain={plain} />
          <VisitUs site={site} />
        </div>
      ) : <VisitUs site={site} />}
    </section>
  );
}

async function ReviewsPart() {
  const [{ site }, testimonials] = await Promise.all([getSettings(), getTestimonials()]);
  return <ReviewsBand testimonials={testimonials} site={site} />;
}

/**
 * One live part. Parts inside a section (fares, the cancellation timeline) fill the section's column; full-width
 * parts (About Us) draw their own band. `id` names the band's heading for screen readers.
 */
export function LivePart({ block, id = "", plain }: { block: Live; id?: string; plain: (s: string) => string }) {
  switch (block.part) {
    case "fare-sum": return <FareSumPart />;
    case "fare-example": return <FareExamplePart />;
    case "fare-covers": return <FareCoversPart />;
    case "local-packages": return <LocalPackagesPart />;
    case "airport-ranges": return <AirportRangesPart />;
    case "rates": return <RatesPart />;
    case "cancel-timeline": return <CancelTimelinePart />;
    case "fleet": return <FleetBand block={block} id={id} plain={plain} />;
    case "destinations":
      return (
        <section className="section bg-surface" aria-labelledby={block.title ? id : undefined}>
          <div className="container-x">
            <BandHeading block={block} id={id} plain={plain} />
            <Destinations />
          </div>
        </section>
      );
    case "reviews": return <ReviewsPart />;
    case "how-it-works": return <HowItWorks />;
    case "visit-us": return <VisitBand block={block} id={id} plain={plain} />;
  }
}
