import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, CarFront, Users } from "lucide-react";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { cn, formatINR } from "@/lib/utils";
import type { CategoryCardData } from "@/modules/content/category-cards";

/** Glass chip for text on photos and dark bands. */
export const glass = "bg-white/[0.07] ring-1 ring-white/15 backdrop-blur";

/** Label wraps instead of truncating; the value is pinned to the bottom at a fixed line height, so tiles align. */
function PriceTile({ label, value, unit }: { label: ReactNode; value: number | null; unit?: string }) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-1 bg-surface/70 px-4 py-3.5">
      <dt className="text-[11px] leading-4 font-medium tracking-[0.08em] text-muted uppercase">{label}</dt>
      <dd className="flex items-baseline text-ink">
        {value
          ? <><span className="mr-1 text-xs leading-none text-muted">from</span><span className="font-display text-xl leading-7 font-bold tabular-nums">{formatINR(value)}</span>{unit && <span className="text-sm leading-none text-muted">/{unit}</span>}</>
          : <span className="text-sm leading-7 font-semibold text-ink/70">On request</span>}
      </dd>
    </div>
  );
}

/**
 * One vehicle type: photo, seat range, lowest outstation and local fares, seating options and the Book and
 * tariff buttons. The home page shows it on the dark fleet band; blog posts and the fleet page show it on white.
 * A type with no vehicle on the site yet shows its seat range, fares on request and an Ask for a fare button.
 * It only draws the data from categoryCardData(), so the home page can add cards it fetches later.
 */
export function CategoryCard({ card: c, className, imageSizes = "(min-width:1024px) 50vw, 100vw" }: {
  card: CategoryCardData; className?: string; imageSizes?: string;
}) {
  const onRequest = c.models.length === 0;
  return (
    <SpotlightCard
      as="article"
      glowBorder
      className={cn("surface-light flex flex-col rounded-3xl bg-white p-2 ring-1 ring-black/5 transition duration-300 hover:-translate-y-1", className)}
    >
      {/* Photo */}
      <div className="relative aspect-[16/10] overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-brand-50 to-surface">
        {c.imageUrl && (
          <SmartImage src={c.imageUrl} alt={c.name} fill sizes={imageSizes}
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0b1220]/60 to-transparent" aria-hidden />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          {c.seatRange && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white ${glass} bg-[#0b1220]/35`}>
              <Users className="size-3.5 text-amber-300" aria-hidden />{c.seatRange}
            </span>
          )}
          {!onRequest && (
            <span className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white ${glass} bg-[#0b1220]/35`}>
              <CarFront className="size-3.5 text-amber-300" aria-hidden />{c.models.length} model{c.models.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* Details. A container, so the Book label follows the card's width (wide on the home band, narrow in a post). */}
      <div className="@container relative z-[3] flex flex-1 flex-col gap-5 px-3 pt-5 pb-3 sm:px-4 sm:pt-6 sm:pb-4">
        <div>
          <h3 className="text-2xl font-bold text-ink">{c.name}</h3>
          {c.shortDescription && <p className="mt-1 line-clamp-2 text-sm text-muted sm:text-[15px]">{c.shortDescription}</p>}
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line/70 ring-1 ring-line/70">
          <PriceTile label="Outstation" value={c.perKmFrom} unit="km" />
          <PriceTile
            label={c.localFrom ? <>Local <span className="whitespace-nowrap">{c.localFrom.label}</span></> : "Local packages"}
            value={c.localFrom?.price ?? null}
          />
        </dl>

        {!onRequest && (
          <div>
            <p className="mb-2 text-[11px] font-medium tracking-[0.08em] text-muted uppercase">Choose seating</p>
            <ul className="flex flex-wrap gap-2" aria-label={`${c.name} seating options`}>
              {c.models.map((m) => (
                <li key={m.id}>
                  <Link href={`/vehicles/${m.slug}`} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink/80 ring-1 ring-line transition-colors hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200">
                    {m.seats} seater{m.isLuxury ? " · Luxury" : ""}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Side by side when there's room; stacked full width on a narrow card (a phone), so each is an easy target. */}
        <div className="mt-auto grid grid-cols-1 gap-2.5 pt-1 @2xs:grid-cols-2">
          <Link href={`/fleet/${c.slug}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600">
            <span className="@sm:hidden">Book now</span><span className="hidden @sm:inline">Book {c.name}</span>
          </Link>
          <Link href={`/fleet/${c.slug}#tariff`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:bg-surface">
            {onRequest ? "Ask for a fare" : "View tariff"} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </SpotlightCard>
  );
}
