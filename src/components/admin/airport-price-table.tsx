"use client";

/* eslint-disable @next/next/no-img-element -- small cover thumbnails */

import { Bus, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { saveAirportPricesAction } from "@/modules/admin/fleet-actions";
import { MAX_AIRPORT_RANGES } from "@/modules/admin/fleet-schema";
import { airportRangeLabel } from "@/modules/fares/engine";
import { NumField, type Num } from "./crm/price-fields";
import { useCrmForm, type Msg } from "./crm/use-crm-form";
import { ListHead } from "./list-ui";
import { ActionBar, focusField, SaveStatus } from "./ui";

/** A vehicle's prices, one per range in the order of `AirportPriceValue.ranges`. */
export type AirportPriceRow = { model_id: string; name: string; seats: number; cover: string | null; hidden: boolean; prices: Num[] };
export type AirportPriceValue = { ranges: Num[]; rows: AirportPriceRow[]; tax: Num };

/** In the form a range keeps its id while its km change or the ranges are put in order, and prices hang off that id. */
type Range = { id: number; km: Num };
type Row = Omit<AirportPriceRow, "prices"> & { prices: Record<number, Num> };

const thumb = (url: string) => url.replace("/upload/f_auto,q_auto/", "/upload/f_auto,q_auto,c_fill,w_120,h_90/");
const byKm = (a: Range, b: Range) => (a.km ?? Infinity) - (b.km ?? Infinity);

/** "Up to 100 km", "100 to 200 km": the range below decides where this one starts. */
function rangeLabels(ranges: Range[]) {
  return ranges.map((r) => {
    if (r.km == null) return "New range";
    const below = ranges.reduce((m, x) => (x !== r && x.km != null && x.km < r.km! ? Math.max(m, x.km) : m), 0);
    return airportRangeLabel(r.km, below || null);
  });
}

/** A number box without a visible label, for a table cell; the column header names it. */
function Cell({ id, label, value, onChange, error }: { id: string; label: string; value: Num; onChange: (v: Num) => void; error?: string }) {
  return (
    <div className="min-w-0">
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">₹</span>
        <Input id={id} aria-label={label} type="number" min={0} step="any" inputMode="decimal" value={value ?? ""}
          aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className="h-10 pl-7 text-sm tabular-nums" />
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

/**
 * One airport's prices by km range: the ranges along the top, a row per vehicle, one Save. A trip gets the price of the
 * first range its road distance fits in. A blank price means the vehicle isn't offered for that range.
 */
export function AirportPriceTable({ airportId, airportLabel, initial }: { airportId: string; airportLabel: string; initial: AirportPriceValue }) {
  const f = useCrmForm({
    ranges: initial.ranges.map((km, id): Range => ({ id, km })),
    rows: initial.rows.map((r): Row => ({ ...r, prices: Object.fromEntries(r.prices.map((p, id) => [id, p])) })),
    tax: initial.tax,
  }, "ap");
  const { v, errors: e, msg, fid } = f;
  const nextId = useRef(initial.ranges.length);
  const shown = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || msg.ok || shown.current === msg) return;
    shown.current = msg;
    const first = Object.keys(e)[0];
    if (first) focusField(fid(first));
  }, [msg, e, fid]);

  const labels = rangeLabels(v.ranges);
  const setKm = (c: number, km: Num) => {
    f.setV((x) => ({ ...x, ranges: x.ranges.map((r, n) => (n === c ? { ...r, km } : r)) }));
    f.clearErrors((k) => k.startsWith("ranges."));
  };
  // Back in order once the km box is left, so the columns read from the nearest range out.
  const sortRanges = () => f.setV((x) => (x.ranges.every((r, n) => n === 0 || byKm(x.ranges[n - 1]!, r) <= 0) ? x : { ...x, ranges: [...x.ranges].sort(byKm) }));
  const addRange = () => {
    const id = nextId.current++;
    f.setV((x) => ({ ...x, ranges: [...x.ranges, { id, km: null }] }));
    requestAnimationFrame(() => focusField(fid(`ranges.${v.ranges.length}`)));
  };
  const removeRange = (c: number) => {
    const id = v.ranges[c]!.id;
    f.setV((x) => ({ ...x, ranges: x.ranges.filter((r) => r.id !== id), rows: x.rows.map((r) => ({ ...r, prices: Object.fromEntries(Object.entries(r.prices).filter(([k]) => Number(k) !== id)) })) }));
    f.clearErrors((k) => k.startsWith("ranges.") || k.startsWith("rows."));
  };
  const setPrice = (i: number, c: number, price: Num) => {
    const id = v.ranges[c]!.id;
    f.setV((x) => ({ ...x, rows: x.rows.map((r, n) => (n === i ? { ...r, prices: { ...r.prices, [id]: price } } : r)) }));
    f.clearErrors((k) => k === `rows.${i}.prices.${c}`);
  };

  const offered = v.rows.filter((r) => v.ranges.some((g) => (r.prices[g.id] ?? 0) > 0)).length;
  const errorCount = Object.keys(e).length;
  const status: Msg = errorCount ? { ok: false, text: `${errorCount} ${errorCount === 1 ? "box needs" : "boxes need"} fixing` } : msg;
  const cols = { "--cols": `minmax(0,1.4fr) repeat(${v.ranges.length}, minmax(0,1fr))` } as React.CSSProperties;
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    f.save(() => saveAirportPricesAction({
      airport_id: airportId, tax_percent: v.tax,
      ranges: v.ranges.map((r) => r.km),
      rows: v.rows.map((r) => ({ model_id: r.model_id, prices: v.ranges.map((g) => r.prices[g.id] ?? null) })),
    }), "Prices saved");
  };

  return (
    <form noValidate onSubmit={save} className="space-y-4 sm:space-y-6">
      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="text-sm font-semibold text-ink sm:text-[15px]">{airportLabel}</h2>
            <p className="mt-0.5 text-xs text-muted">{offered} of {v.rows.length} vehicles priced. Leave a vehicle blank if you don&apos;t offer it.</p>
          </div>
          <div className="w-44">
            <NumField id={fid("tax_percent")} label="GST added on top" suffix="%" value={v.tax} error={e.tax_percent} onChange={(t) => { f.set({ tax: t }); f.clearErrors((k) => k === "tax_percent"); }} />
          </div>
        </header>

        <div className="space-y-3 border-b border-line px-4 py-4 sm:px-5">
          <div>
            <h3 className="text-xs font-semibold text-ink/80">Km ranges</h3>
            <p className="mt-0.5 text-xs text-muted">
              The km are the road between the airport and the customer&apos;s place. A trip gets the price of the first range it fits in, pickups and drops alike. A trip longer than the last range gets a quote from the team.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-start">
            {v.ranges.map((r, c) => (
              <div key={r.id} className="sm:w-40">
                <div className="relative">
                  <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted">Up to</span>
                  <Input id={fid(`ranges.${c}`)} aria-label={`Range ${c + 1}: up to how many km`} type="number" min={1} step={1} inputMode="numeric" value={r.km ?? ""}
                    aria-invalid={e[`ranges.${c}`] ? true : undefined} onBlur={sortRanges}
                    onChange={(ev) => setKm(c, ev.target.value === "" ? null : Number(ev.target.value))} className="h-10 pr-16 pl-12 text-sm tabular-nums" />
                  <span aria-hidden className="pointer-events-none absolute top-1/2 right-9 -translate-y-1/2 text-xs text-muted">km</span>
                  <button type="button" onClick={() => removeRange(c)} aria-label={`Remove the range ${labels[c]}`}
                    className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-red-600">
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
                {e[`ranges.${c}`] && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{e[`ranges.${c}`]}</p>}
              </div>
            ))}
            {v.ranges.length < MAX_AIRPORT_RANGES && (
              <Button type="button" variant="outline" size="sm" className="h-10 bg-white" onClick={addRange}><Plus aria-hidden /> Add a range</Button>
            )}
          </div>
        </div>

        {v.ranges.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted sm:px-5">Add a range to set prices. With no ranges, customers get a quote for airport trips.</p>
        ) : (
          <div className="md:px-3 md:pt-3 md:pb-2" style={cols}>
            <div className="hidden md:block">
              <ListHead cols="md:[grid-template-columns:var(--cols)]"><span>Vehicle</span>{labels.map((l, c) => <span key={v.ranges[c]!.id}>{l}</span>)}</ListHead>
            </div>
            <ul className="divide-y divide-line md:divide-y-0">
              {v.rows.map((r, i) => {
                const rowErrors = v.ranges.some((_, c) => e[`rows.${i}.prices.${c}`]);
                return (
                  <li key={r.model_id} className={cn("grid grid-cols-1 gap-3 px-4 py-3.5 md:grid md:items-start md:gap-x-4 md:border-b md:border-line md:px-3 md:py-3 md:last:border-0 md:[grid-template-columns:var(--cols)]", rowErrors && "bg-red-50/40")}>
                    <div className="flex min-w-0 items-center gap-3 md:pt-1">
                      <span className="grid h-9 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted ring-1 ring-line">
                        {r.cover ? <img src={thumb(r.cover)} alt="" className="size-full object-cover" /> : <Bus className="size-4" aria-hidden />}
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
                        <span className="flex items-center gap-1.5 text-xs text-muted">{r.seats} seats{r.hidden && <Badge tone="slate">Hidden</Badge>}</span>
                      </div>
                    </div>
                    {/* Phones: labelled boxes two by two in the vehicle's card. Tablets and up: plain cells under the column headers. */}
                    <div className="grid grid-cols-2 gap-3 md:contents">
                      {v.ranges.map((g, c) => (
                        <div key={g.id} className="min-w-0">
                          <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">{labels[c]}</span>
                          <Cell id={fid(`rows.${i}.prices.${c}`)} label={`${labels[c]}, ${r.name}`} value={r.prices[g.id] ?? null}
                            error={e[`rows.${i}.prices.${c}`]} onChange={(price) => setPrice(i, c, price)} />
                        </div>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save prices</Button>
        <SaveStatus dirty={f.dirty} msg={status} />
      </ActionBar>
    </form>
  );
}
