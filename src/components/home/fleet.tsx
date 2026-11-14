import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CarFront, Users } from "lucide-react";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { SectionHeading } from "@/components/ui/misc";
import { formatINR, istDate } from "@/lib/utils";
import { startingPrice, type PricingData } from "@/modules/fares/engine";
import type { Category, HomeSection, VehicleModel } from "@/modules/content/types";

export function categoryTariff(category: Category, models: VehicleModel[], pricing: PricingData) {
  const today = istDate(new Date());
  const inCat = models.filter((m) => m.category_id === category.id && m.availability !== "hidden");
  const prices = inCat.map((m) => ({ m, p: startingPrice(m.id, pricing, today) }));
  const perKm = prices.map((x) => x.p.perKm).filter((n): n is number => n !== null);
  const local = prices.map((x) => x.p.localFrom).filter((x): x is NonNullable<typeof x> => x !== null);
  const seats = inCat.map((m) => m.seats);
  return {
    models: inCat,
    perKmFrom: perKm.length ? Math.min(...perKm) : null,
    localFrom: local.sort((a, b) => a.price - b.price)[0] ?? null,
    seatRange: category.seat_range ?? (seats.length ? `${Math.min(...seats)} – ${Math.max(...seats)} seats` : null),
  };
}

const glass = "bg-white/[0.07] ring-1 ring-white/15 backdrop-blur";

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
 * Homepage fleet showcase: dark photo band (same treatment as page headers) with one white card per category.
 * Prices come from the live tariff; categories without published rates show "On request".
 */
export function FleetSection({ section, categories, models, pricing }: { section: HomeSection; categories: Category[]; models: VehicleModel[]; pricing: PricingData }) {
  const wanted = (section.config.categories as string[] | undefined) ?? [];
  const cats = (wanted.length ? categories.filter((c) => wanted.includes(c.slug)) : categories).slice(0, section.max_items);
  if (!cats.length) return null;

  return (
    <section className="page-hero section" aria-labelledby="fleet-h">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading eyebrow="Fleet & tariff" title={<span id="fleet-h">{section.heading}</span>} subtitle={section.subheading} />
          {section.cta_href && (
            <Link href={section.cta_href} className={`mb-8 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-colors hover:bg-white/15 sm:mb-10 ${glass}`}>
              {section.cta_label ?? "View full fleet"} <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>

        <div className={`grid gap-5 sm:gap-6 ${cats.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {cats.map((c) => {
            const t = categoryTariff(c, models, pricing);
            return (
              <SpotlightCard
                key={c.id}
                as="article"
                glowBorder
                className="surface-light flex flex-col rounded-3xl bg-white p-2 shadow-[0_24px_48px_-28px_rgb(0_0_0/0.65)] ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_32px_64px_-28px_rgb(0_0_0/0.75)]"
              >
                {/* Photo */}
                <div className="relative aspect-[16/10] overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-brand-50 to-surface">
                  {c.image_url && (
                    <SmartImage src={c.image_url} alt={c.name} fill sizes="(min-width:1024px) 50vw, 100vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0b1220]/60 to-transparent" aria-hidden />
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    {t.seatRange && (
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white ${glass} bg-[#0b1220]/35`}>
                        <Users className="size-3.5 text-amber-300" aria-hidden />{t.seatRange}
                      </span>
                    )}
                    {t.models.length > 0 && (
                      <span className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white ${glass} bg-[#0b1220]/35`}>
                        <CarFront className="size-3.5 text-amber-300" aria-hidden />{t.models.length} model{t.models.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>

                {/* Details */}
                <div className="relative z-[3] flex flex-1 flex-col gap-5 px-3 pt-5 pb-3 sm:px-4 sm:pt-6 sm:pb-4">
                  <div>
                    <h3 className="text-2xl font-bold text-ink">{c.name}</h3>
                    {c.short_description && <p className="mt-1 line-clamp-2 text-sm text-muted sm:text-[15px]">{c.short_description}</p>}
                  </div>

                  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line/70 ring-1 ring-line/70">
                    <PriceTile label="Outstation" value={t.perKmFrom} unit="km" />
                    <PriceTile
                      label={t.localFrom ? <>Local <span className="whitespace-nowrap">{t.localFrom.label}</span></> : "Local packages"}
                      value={t.localFrom?.price ?? null}
                    />
                  </dl>

                  {t.models.length > 0 && (
                    <div>
                      <p className="mb-2 text-[11px] font-medium tracking-[0.08em] text-muted uppercase">Choose seating</p>
                      <ul className="flex flex-wrap gap-1.5" aria-label={`${c.name} seating options`}>
                        {t.models.map((m) => (
                          <li key={m.id}>
                            <Link href={`/vehicles/${m.slug}`} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-ink/80 ring-1 ring-line transition-colors hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200">
                              {m.seats} seater{m.is_luxury ? " · Luxury" : ""}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-auto grid grid-cols-2 gap-2.5 pt-1">
                    <Link href={`/fleet/${c.slug}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgb(59_130_246/0.7)] transition-colors hover:bg-brand-600">
                      <span className="sm:hidden">Book now</span><span className="hidden sm:inline">Book {c.name}</span>
                    </Link>
                    <Link href={`/fleet/${c.slug}#tariff`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:bg-surface">
                      View tariff <ArrowUpRight className="size-4" aria-hidden />
                    </Link>
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}
