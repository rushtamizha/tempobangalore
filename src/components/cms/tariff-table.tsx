import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { andList, formatINR, istDate } from "@/lib/utils";
import { permitStates, pickEffective, type PricingData } from "@/modules/fares/engine";
import type { VehicleModel } from "@/modules/content/types";

/** The table's note: what outstation fares leave out, with the states whose permit is already in the fare. */
const note = (states: string[]) => `Current tariff. Outstation fares go by the road distance to your destination and back. ${states.length
  ? `Driver bata, toll, parking, GST and permits for states other than ${andList(states)} are extra.`
  : "Driver bata, toll, parking, state permit and GST are extra."}`;

function QuoteLink() {
  return (
    <Link href="/book" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700">
      Get a quote <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/**
 * Public tariff, built live from the admin fare rules. Phones get one compact card per vehicle; tablets and up get
 * the full table. Vehicles without published rates show a single "Rates on request" line instead of empty cells.
 */
export function TariffTable({ models, pricing, caption }: { models: VehicleModel[]; pricing: PricingData; caption?: string }) {
  const today = istDate(new Date());
  const rows = models.map((m) => {
    const rt = pickEffective(pricing.fareRules.filter((r) => r.model_id === m.id && r.trip_type === "round_trip"), today);
    const pkgs = pricing.localPackages.filter((p) => p.model_id === m.id && pickEffective([p], today)).sort((a, b) => a.hours - b.hours);
    return { m, rt, pkgs, priced: Boolean(rt || pkgs.length) };
  });
  const pkgLabels = [...new Set(rows.flatMap((r) => r.pkgs.map((p) => p.label)))];
  const columns = 4 + pkgLabels.length;
  const text = caption ?? note(permitStates(pricing.permits));

  return (
    <div className="card overflow-hidden">
      <p className="border-b border-line px-4 py-3 text-xs text-muted">{text}</p>

      {/* Phones: one card per vehicle */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map(({ m, rt, pkgs, priced }) => (
          <li key={m.id} className="px-4 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={`/vehicles/${m.slug}`} className="min-w-0 font-semibold text-ink hover:text-brand-600">{m.name}</Link>
              {rt
                ? <span className="shrink-0 text-sm text-muted">from <strong className="font-display text-base text-ink tabular-nums">{formatINR(rt.per_km)}</strong>/km</span>
                : !priced && <span className="shrink-0 text-xs font-medium text-muted">Rates on request</span>}
            </div>
            {priced ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl bg-surface/70 p-3 text-sm">
                {rt && <div><dt className="text-xs text-muted">Outstation</dt><dd className="font-semibold tabular-nums">{formatINR(rt.per_km)}/km</dd></div>}
                {rt?.driver_allowance_per_day ? <div><dt className="text-xs text-muted">Driver bata</dt><dd className="font-semibold tabular-nums">{formatINR(rt.driver_allowance_per_day)}/day</dd></div> : null}
                {rt?.min_km_per_day ? <div><dt className="text-xs text-muted">Minimum</dt><dd className="font-semibold tabular-nums">{rt.min_km_per_day} km/day</dd></div> : null}
                {pkgs.map((p) => (
                  <div key={p.id}><dt className="text-xs text-muted">Local {p.label}</dt><dd className="font-semibold tabular-nums">{formatINR(p.price)}</dd></div>
                ))}
              </dl>
            ) : (
              <p className="mt-1.5 text-sm"><QuoteLink /></p>
            )}
          </li>
        ))}
      </ul>

      {/* Tablets and up: full table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{text}</caption>
          <thead className="bg-surface text-left">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Vehicle</th>
              <th scope="col" className="px-4 py-3 font-semibold">Outstation /km</th>
              <th scope="col" className="px-4 py-3 font-semibold">Min km/day</th>
              <th scope="col" className="px-4 py-3 font-semibold">Driver bata/day</th>
              {pkgLabels.map((l) => <th key={l} scope="col" className="px-4 py-3 font-semibold">Local {l}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ m, rt, pkgs, priced }) => (
              <tr key={m.id}>
                <th scope="row" className="px-4 py-3 text-left font-semibold"><Link href={`/vehicles/${m.slug}`} className="hover:text-brand-600">{m.name}</Link></th>
                {priced ? (
                  <>
                    <td className="px-4 py-3 tabular-nums">{rt ? formatINR(rt.per_km) : "On request"}</td>
                    <td className="px-4 py-3 tabular-nums">{rt?.min_km_per_day ? `${rt.min_km_per_day} km` : "—"}</td>
                    <td className="px-4 py-3 tabular-nums">{rt?.driver_allowance_per_day ? formatINR(rt.driver_allowance_per_day) : "—"}</td>
                    {pkgLabels.map((l) => {
                      const p = pkgs.find((x) => x.label === l);
                      return <td key={l} className="px-4 py-3 tabular-nums">{p ? formatINR(p.price) : "—"}</td>;
                    })}
                  </>
                ) : (
                  <td colSpan={columns - 1} className="px-4 py-3 text-muted">Rates on request · <QuoteLink /></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
