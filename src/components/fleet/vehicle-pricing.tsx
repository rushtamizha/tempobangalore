import Link from "next/link";
import { ArrowRight, Clock, Info, Moon, Plane, Route, Sun, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatINR, istDate } from "@/lib/utils";
import { pickEffective, type PricingData } from "@/modules/fares/engine";

/*
 * Detailed tariff for one vehicle, read live from the active fare rules, local packages and airport fares.
 * Only published (active, currently effective) rates are shown; nothing is shown as ₹0.
 */

function Row({ icon: Icon, label, value, hint }: { icon?: LucideIcon; label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="flex min-w-0 items-center gap-2.5 text-sm text-ink/80">
        {Icon && <Icon className="size-4 shrink-0 text-muted" aria-hidden />}
        <span className="min-w-0">{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      </span>
      <span className="shrink-0 text-right text-sm font-semibold text-ink tabular-nums">{value}</span>
    </li>
  );
}

function Card({ icon: Icon, title, tone, children }: { icon: LucideIcon; title: string; tone: string; children: ReactNode }) {
  return (
    <section className="panel flex flex-col">
      <header className="flex items-center gap-2.5 border-b border-line/80 px-5 py-4">
        <span className={`grid size-9 place-items-center rounded-xl ring-1 ${tone}`}><Icon className="size-[18px]" aria-hidden /></span>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      </header>
      <div className="flex flex-1 flex-col px-5 pb-2">{children}</div>
    </section>
  );
}

const perUnit = (amount: number, unit: string) => <>{formatINR(amount)}<span className="font-normal text-muted">/{unit}</span></>;

/** `stacked`: one card per row for the narrow column beside the photo slider; the footer note is left to the caller. */
export function VehiclePricing({ modelId, pricing, stacked = false }: { modelId: string; pricing: PricingData; stacked?: boolean }) {
  const today = istDate(new Date());
  const rule = (t: "round_trip" | "one_way") => pickEffective(pricing.fareRules.filter((r) => r.model_id === modelId && r.trip_type === t), today);
  const rt = rule("round_trip");
  const ow = rule("one_way");
  const out = rt ?? ow;
  const pkgs = pricing.localPackages
    .filter((p) => p.model_id === modelId && p.price > 0 && pickEffective([p], today))
    .sort((a, b) => a.hours - b.hours || a.km - b.km);
  const airport = pricing.airportFares.filter((a) => a.model_id === modelId && a.price > 0 && pickEffective([a], today));

  // Show shared extra-charge rates once; fall back to per-package hints when packages differ.
  const same = <K extends "extra_km_rate" | "extra_hour_rate">(k: K) => {
    const vals = [...new Set(pkgs.map((p) => p[k]).filter((v): v is number => v !== null && v > 0))];
    return vals.length === 1 ? vals[0]! : null;
  };
  const pkgExtraKm = same("extra_km_rate");
  const pkgExtraHr = same("extra_hour_rate");

  if (!out && !pkgs.length && !airport.length) {
    return (
      <div className="panel flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-ink">Rates on request</p>
          <p className="mt-1 text-sm text-muted">Send your trip details and our team will share an accurate quote. No obligation.</p>
        </div>
        <Link href="/book" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600">Request a quote <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
    );
  }

  const cards = [out, pkgs.length, airport.length].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${stacked ? "" : `sm:gap-5 ${cards >= 3 ? "lg:grid-cols-3" : cards === 2 ? "md:grid-cols-2" : ""}`}`}>
        {out && (
          <Card icon={Route} title="Outstation" tone="bg-brand-50 text-brand-600 ring-brand-100">
            <div className="border-b border-line/70 py-4">
              <p className="text-xs font-medium tracking-wide text-muted uppercase">Outstation price</p>
              <p className="mt-0.5 font-display text-3xl font-extrabold tracking-tight text-ink tabular-nums">
                <span className="mr-1 align-middle text-sm font-semibold text-muted">Starts @</span>{perUnit(out.per_km, "km")}
              </p>
            </div>
            <ul className="divide-y divide-line/70">
              {rt && ow && ow.per_km !== rt.per_km && <Row icon={Route} label="One way" value={perUnit(ow.per_km, "km")} />}
              {out.driver_allowance_per_day > 0 && <Row icon={Sun} label="Day driver beta allowance" value={perUnit(out.driver_allowance_per_day, "day")} />}
              {out.night_allowance > 0 && <Row icon={Moon} label="Night driver beta allowance" value={perUnit(out.night_allowance, "night")} hint="Multi-day round trips" />}
              {rt && rt.min_km_per_day > 0 && <Row label="Minimum per day (round trip)" value={`${rt.min_km_per_day} km`} />}
              {ow && ow.min_km_one_way > 0 && <Row label="Minimum (one way)" value={`${ow.min_km_one_way} km`} />}
              {out.extra_km_rate && <Row label="Extra charges per km" value={perUnit(out.extra_km_rate, "km")} />}
              {out.extra_hour_rate && <Row label="Extra charges per hour" value={perUnit(out.extra_hour_rate, "hr")} />}
            </ul>
          </Card>
        )}

        {pkgs.length > 0 && (
          <Card icon={Clock} title="Local packages" tone="bg-amber-50 text-amber-600 ring-amber-100">
            <ul className="divide-y divide-line/70">
              {pkgs.map((p) => (
                <Row
                  key={p.id}
                  label={<span className="font-medium text-ink">{p.hours} hr {p.km} km</span>}
                  hint={pkgExtraKm === null && pkgExtraHr === null && (p.extra_km_rate || p.extra_hour_rate)
                    ? [p.extra_km_rate && `+${formatINR(p.extra_km_rate)}/km`, p.extra_hour_rate && `+${formatINR(p.extra_hour_rate)}/hr`].filter(Boolean).join(" · ")
                    : undefined}
                  value={<><span className="mr-1 text-xs font-medium text-muted">Starts @</span>{formatINR(p.price)}</>}
                />
              ))}
            </ul>
            {(pkgExtraHr || pkgExtraKm) && (
              <ul className="mt-auto -mx-5 divide-y divide-line/70 border-t border-line/80 bg-surface/60 px-5">
                {pkgExtraHr && <Row label="Extra charges per hour" value={perUnit(pkgExtraHr, "hr")} />}
                {pkgExtraKm && <Row label="Extra charges per km" value={perUnit(pkgExtraKm, "km")} />}
              </ul>
            )}
          </Card>
        )}

        {airport.length > 0 && (
          <Card icon={Plane} title="Airport transfers" tone="bg-sky-50 text-sky-600 ring-sky-100">
            <ul className="divide-y divide-line/70">
              {airport.map((a) => (
                <Row key={a.id} label={`${a.direction === "pickup" ? "Pickup from" : "Drop to"} ${a.airport_code}`}
                  hint={a.included_km ? `Includes ${a.included_km} km${a.extra_km_rate ? `, then ${formatINR(a.extra_km_rate)}/km` : ""}` : undefined}
                  value={<><span className="mr-1 text-xs font-medium text-muted">Starts @</span>{formatINR(a.price)}</>} />
              ))}
            </ul>
          </Card>
        )}
      </div>

      {!stacked && <div className="flex flex-col gap-3 rounded-2xl border border-line/80 bg-surface/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="flex items-start gap-2 text-xs text-muted sm:items-center sm:text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-brand-500 sm:mt-0" aria-hidden />
          Tolls, parking and interstate permits are extra unless stated. Your exact fare is calculated for your trip before you submit.
        </p>
        <Link href="/book" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90">
          Get exact fare <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>}
    </div>
  );
}
