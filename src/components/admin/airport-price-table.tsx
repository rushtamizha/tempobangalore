"use client";

/* eslint-disable @next/next/no-img-element -- small cover thumbnails */

import { Bus } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { saveAirportPricesAction } from "@/modules/admin/fleet-actions";
import { NumField, type Num } from "./crm/price-fields";
import { useCrmForm, type Msg } from "./crm/use-crm-form";
import { ListHead } from "./list-ui";
import { ActionBar, focusField, SaveStatus } from "./ui";

export type AirportPriceRow = {
  model_id: string; name: string; seats: number; cover: string | null; hidden: boolean;
  pickup_id: string | null; pickup: Num; drop_id: string | null; drop: Num; included_km: Num; extra_km_rate: Num;
};
type Field = "pickup" | "drop" | "included_km" | "extra_km_rate";

const COLS = "md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]";
const FIELDS: { key: Field; label: string; prefix?: string; suffix?: string; whole?: boolean }[] = [
  { key: "pickup", label: "Pickup from airport", prefix: "₹" },
  { key: "drop", label: "Drop to airport", prefix: "₹" },
  { key: "included_km", label: "Km included", suffix: "km", whole: true },
  { key: "extra_km_rate", label: "Extra km", prefix: "₹" },
];
const thumb = (url: string) => url.replace("/upload/f_auto,q_auto/", "/upload/f_auto,q_auto,c_fill,w_120,h_90/");

/** A number box without a visible label, for a table cell; the column header names it. */
function Cell({ id, label, value, onChange, prefix, suffix, whole, error }: {
  id: string; label: string; value: Num; onChange: (v: Num) => void; prefix?: string; suffix?: string; whole?: boolean; error?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="relative">
        {prefix && <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">{prefix}</span>}
        <Input id={id} aria-label={label} type="number" min={0} step={whole ? 1 : "any"} inputMode={whole ? "numeric" : "decimal"} value={value ?? ""}
          aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className={cn("h-10 text-sm tabular-nums", prefix && "pl-7", suffix && "pr-11")} />
        {suffix && <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

/** Every vehicle's transfer prices for one airport, in one table with one Save. Blank means the vehicle isn't offered there. */
export function AirportPriceTable({ airportId, airportLabel, initial, tax }: { airportId: string; airportLabel: string; initial: AirportPriceRow[]; tax: Num }) {
  const f = useCrmForm({ rows: initial, tax }, "ap");
  const { v, errors: e, msg, fid } = f;
  const shown = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || msg.ok || shown.current === msg) return;
    shown.current = msg;
    const first = Object.keys(e)[0];
    if (first) focusField(fid(first));
  }, [msg, e, fid]);
  const setCell = (i: number, k: Field, val: Num) => {
    f.setV((x) => ({ ...x, rows: x.rows.map((r, n) => (n === i ? { ...r, [k]: val } : r)) }));
    f.clearErrors((key) => key === `rows.${i}.${k}`);
  };
  const offered = v.rows.filter((r) => (r.pickup ?? 0) > 0 || (r.drop ?? 0) > 0).length;
  const errorCount = Object.keys(e).length;
  const status: Msg = errorCount ? { ok: false, text: `${errorCount} ${errorCount === 1 ? "price needs" : "prices need"} fixing` } : msg;
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    f.save(() => saveAirportPricesAction({
      airport_id: airportId, tax_percent: v.tax,
      rows: v.rows.map((r) => ({ model_id: r.model_id, pickup_id: r.pickup_id, pickup: r.pickup, drop_id: r.drop_id, drop: r.drop, included_km: r.included_km, extra_km_rate: r.extra_km_rate })),
    }), "Prices saved");
  };

  return (
    <form noValidate onSubmit={save} className="space-y-4 sm:space-y-6">
      <section className="overflow-hidden rounded-2xl border border-line/80 bg-white">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line/80 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="text-sm font-semibold text-ink sm:text-[15px]">{airportLabel}</h2>
            <p className="mt-0.5 text-xs text-muted">{offered} of {v.rows.length} vehicles priced. Leave a vehicle blank if you don&apos;t offer it here.</p>
          </div>
          <div className="w-44">
            <NumField id={fid("tax_percent")} label="GST added on top" suffix="%" value={v.tax} error={e.tax_percent} onChange={(t) => { f.set({ tax: t }); f.clearErrors((k) => k === "tax_percent"); }} />
          </div>
        </header>

        <div className="md:px-3 md:pt-3 md:pb-2">
          <div className="hidden md:block">
            <ListHead cols={COLS}><span>Vehicle</span>{FIELDS.map((x) => <span key={x.key}>{x.label}</span>)}</ListHead>
          </div>
          <ul className="divide-y divide-line/70 md:divide-y-0">
            {v.rows.map((r, i) => {
              const rowErrors = FIELDS.some((x) => e[`rows.${i}.${x.key}`]);
              return (
                <li key={r.model_id} className={cn(`grid grid-cols-1 gap-3 px-4 py-3.5 md:grid ${COLS} md:items-start md:gap-x-4 md:border-b md:border-line/60 md:px-3 md:py-3 md:last:border-0`, rowErrors && "bg-red-50/40")}>
                  <div className="flex min-w-0 items-center gap-3 md:pt-1">
                    <span className="grid h-9 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted ring-1 ring-line/70">
                      {r.cover ? <img src={thumb(r.cover)} alt="" className="size-full object-cover" /> : <Bus className="size-4" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted">{r.seats} seats{r.hidden && <Badge tone="slate">Hidden</Badge>}</span>
                    </div>
                  </div>
                  {/* Phones: labelled fields two by two. Tablets and up: plain cells under the column headers. */}
                  <div className="grid grid-cols-2 gap-3 md:contents">
                    {FIELDS.map((x) => (
                      <div key={x.key} className="min-w-0">
                        <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">{x.label}</span>
                        <Cell id={fid(`rows.${i}.${x.key}`)} label={`${x.label}, ${r.name}`} value={r[x.key]} prefix={x.prefix} suffix={x.suffix} whole={x.whole}
                          error={e[`rows.${i}.${x.key}`]} onChange={(val) => setCell(i, x.key, val)} />
                      </div>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save prices</Button>
        <SaveStatus dirty={f.dirty} msg={status} />
      </ActionBar>
    </form>
  );
}
