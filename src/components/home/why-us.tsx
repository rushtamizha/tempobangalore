import { BadgeCheck, MapPinned, ReceiptIndianRupee, Sparkles, Wallet, type LucideIcon } from "lucide-react";
import { vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { formatINR, istDate } from "@/lib/utils";
import { startingPrice, type PricingData } from "@/modules/fares/engine";
import type { HomeSection, VehicleModel } from "@/modules/content/types";

type Reason = { title: string; body: string; icon?: string };
type Theme = { icon: LucideIcon; tint: string };

/** Icon and tint per reason: an explicit `icon` key in the admin config wins, otherwise keywords in the title, then the body. */
const THEMES: Record<string, Theme & { match: RegExp }> = {
  pricing: { icon: ReceiptIndianRupee, tint: "bg-emerald-50 text-emerald-600 ring-emerald-100", match: /pric|fare|tariff|rate/i },
  payment: { icon: Wallet, tint: "bg-brand-50 text-brand-600 ring-brand-100", match: /pay|advance|free/i },
  vehicle: { icon: Sparkles, tint: "bg-amber-50 text-amber-600 ring-amber-100", match: /vehicle|clean|kept|maint/i },
  local: { icon: MapPinned, tint: "bg-violet-50 text-violet-600 ring-violet-100", match: /local|team|bangalore|route|people/i },
};
const FALLBACK: Theme = { icon: BadgeCheck, tint: "bg-brand-50 text-brand-600 ring-brand-100" };

function themeFor(r: Reason): Theme {
  if (r.icon && THEMES[r.icon]) return THEMES[r.icon]!;
  const all = Object.values(THEMES);
  return all.find((t) => t.match.test(r.title)) ?? all.find((t) => t.match.test(r.body)) ?? FALLBACK;
}

/** Facts computed from the live fleet and tariff, so the numbers are always true. */
function fleetFacts(models: VehicleModel[], pricing: PricingData) {
  const live = models.filter((m) => m.availability !== "hidden");
  if (!live.length) return [];
  const seats = live.map((m) => m.seats);
  const min = Math.min(...seats);
  const max = Math.max(...seats);
  const today = istDate(new Date());
  const perKm = live.map((m) => startingPrice(m.id, pricing, today).perKm).filter((n): n is number => n !== null);
  return [
    { label: "Vehicle types", value: String(live.length) },
    { label: "Seats per vehicle", value: min === max ? String(min) : `${min}–${max}` },
    ...(perKm.length ? [{ label: "Lowest outstation rate", value: `${formatINR(Math.min(...perKm))}/km` }] : []),
  ];
}

/** "Why us": heading and live fleet facts on the left, one card per reason on the right (stacked on phones). */
export function WhyUs({ section, models, pricing }: { section: HomeSection; models: VehicleModel[]; pricing: PricingData }) {
  const reasons = ((section.config.items as Reason[] | undefined) ?? []).slice(0, section.max_items);
  if (!reasons.length) return null;
  const facts = fleetFacts(models, pricing);

  return (
    <section className="section container-x" aria-labelledby="why-h">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow mb-2">Why us</p>
          <h2 id="why-h" className="text-3xl font-bold text-ink sm:text-4xl lg:text-5xl lg:leading-[1.1]">{section.heading}</h2>
          {section.subheading && <p className="mt-4 max-w-md text-base text-muted sm:text-lg">{section.subheading}</p>}
          {facts.length > 0 && (
            <dl className={`mt-8 grid max-w-md divide-x divide-line/80 overflow-hidden rounded-2xl bg-surface/70 ring-1 ring-line/70 ${facts.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
              {facts.map((f) => (
                <div key={f.label} className="flex min-w-0 flex-col gap-1 px-4 py-4 sm:px-5">
                  <dt className="text-xs leading-snug text-muted">{f.label}</dt>
                  {/* Value shown first so values line up even when labels wrap to different line counts. */}
                  <dd className="order-first font-display text-xl font-bold text-ink tabular-nums sm:text-2xl">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <ul className="grid gap-4 sm:grid-cols-2">
          {reasons.map((r, i) => {
            const { icon: Icon, tint } = themeFor(r);
            return (
              <li key={r.title} className="flex">
                <SpotlightCard glowBorder className={`${vehicleCardSurface} flex w-full flex-col p-5 sm:p-6`}>
                  <div className="relative z-[3] flex items-start justify-between">
                    <span className={`grid size-11 place-items-center rounded-xl ring-1 ${tint}`}><Icon className="size-5" aria-hidden /></span>
                    <span className="text-xs font-semibold text-muted/70 tabular-nums" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <h3 className="relative z-[3] mt-5 text-lg leading-snug font-semibold text-ink">{r.title}</h3>
                  <p className="relative z-[3] mt-1.5 text-sm leading-relaxed text-muted">{r.body}</p>
                </SpotlightCard>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
