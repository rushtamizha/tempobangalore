import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { blankAirport, blankLocal, blankOneWay, blankRoundTrip, type LocalPrice, type TripPrices } from "@/modules/crm/vendor-fleet";
import { focusField } from "../ui";

/*
 * Price entry pieces shared by the vendor form, the driver form and the Our vehicles form: a titled block, one kind of
 * trip (offered once its main price is filled in), a number field with a ₹ or km marker, and the prices of all four
 * kinds of trip.
 */

export type Num = number | null;

export const priced = (x: Num) => x != null && x > 0;
/** Anything typed in a trip's fields, so it can be cleared in one go. */
export const hasValues = (o: object) => Object.entries(o).some(([k, val]) => k !== "id" && val != null);

export function Block({ title, help, action, children }: { title: string; help?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-48">
          <h4 className="text-[13px] font-semibold text-ink">{title}</h4>
          {help && <p className="mt-0.5 text-xs text-muted">{help}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One kind of trip. It counts as offered once its main price is filled in. */
export function Trip({ title, offered, onClear, children }: { title: string; offered: boolean; onClear?: () => void; children: ReactNode }) {
  return (
    <div className={cn("rounded-xl border", offered ? "border-line" : "border-dashed border-line")}>
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
        <p className="text-sm font-medium text-ink">{title}</p>
        <span className="flex items-center gap-2.5">
          {offered ? <Badge tone="green">Offered</Badge> : <span className="text-xs text-muted">Not offered</span>}
          {onClear && <button type="button" onClick={onClear} className="text-xs font-medium text-muted transition-colors hover:text-red-600">Clear</button>}
        </span>
      </div>
      <div className="border-t border-line px-3.5 py-3">{children}</div>
    </div>
  );
}

export function NumField({ id, label, value, onChange, prefix, suffix, whole, error }: {
  id: string; label: string; value: Num; onChange: (v: Num) => void; prefix?: string; suffix?: string; whole?: boolean; error?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block truncate text-xs font-medium text-ink/70" title={label}>{label}</label>
      <div className="relative">
        {prefix && <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">{prefix}</span>}
        <Input id={id} type="number" min={0} step={whole ? 1 : "any"} inputMode={whole ? "numeric" : "decimal"} value={value ?? ""} aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className={cn("h-10 text-sm tabular-nums", prefix && "pl-7", suffix && "pr-11")} />
        {suffix && <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

/** A local package the website offers, given as a one-tap starting point. */
export type PackagePreset = { label: string; hours: number; km: number };
type PricedTrip = "round_trip" | "one_way" | "airport";

/**
 * The price of each kind of trip: outstation round trip, outstation one way, local packages and airport transfer.
 * `at` turns a field into its form path (for errors and ids), e.g. "round_trip.per_km" → "fleet.0.round_trip.per_km".
 */
export function TripPriceFields({ value, onChange, at, errors, fid, clearErrors, packages }: {
  value: TripPrices; onChange: (fn: (x: TripPrices) => TripPrices) => void; at: (path: string) => string;
  errors: Record<string, string>; fid: (k: string) => string; clearErrors: (match?: (k: string) => boolean) => void; packages: PackagePreset[];
}) {
  const err = (path: string) => errors[at(path)];
  /** Change one field and drop its error. */
  const change = (path: string, fn: (x: TripPrices) => TripPrices) => { onChange(fn); clearErrors((k) => k === at(path)); };
  const setPrice = (trip: PricedTrip, field: string, val: Num) => change(`${trip}.${field}`, (x) => ({ ...x, [trip]: { ...x[trip], [field]: val } }));
  const clearTrip = (trip: PricedTrip | "local") => {
    onChange((x) => ({ ...x, round_trip: trip === "round_trip" ? blankRoundTrip() : x.round_trip, one_way: trip === "one_way" ? blankOneWay() : x.one_way,
      airport: trip === "airport" ? blankAirport() : x.airport, local: trip === "local" ? [] : x.local }));
    clearErrors((k) => k.startsWith(at(`${trip}.`)));
  };
  const setLocal = (k: number, field: keyof LocalPrice, val: Num) =>
    change(`local.${k}.${field}`, (x) => ({ ...x, local: x.local.map((p, n) => (n === k ? { ...p, [field]: val } : p)) }));
  const addLocal = (hours: Num = null, km: Num = null) => {
    const k = value.local.length;
    onChange((x) => ({ ...x, local: [...x.local, blankLocal(hours, km)] }));
    setTimeout(() => focusField(fid(at(`local.${k}.${hours ? "package_price" : "package_hours"}`))), 50);
  };
  const removeLocal = (k: number) => {
    onChange((x) => ({ ...x, local: x.local.filter((_, n) => n !== k) }));
    clearErrors((key) => key.startsWith(at("local.")));
  };
  const quick = packages.filter((p) => !value.local.some((l) => l.package_hours === p.hours && l.package_km === p.km));
  const field = (trip: PricedTrip, name: string, label: string, unit: { prefix?: string; suffix?: string; whole?: boolean } = { prefix: "₹" }) => (
    <NumField id={fid(at(`${trip}.${name}`))} label={label} value={(value[trip] as unknown as Record<string, Num>)[name] ?? null} error={err(`${trip}.${name}`)}
      onChange={(val) => setPrice(trip, name, val)} {...unit} />
  );

  return (
    <div className="space-y-3">
      <Trip title="Outstation round trip" offered={priced(value.round_trip.per_km)} onClear={hasValues(value.round_trip) ? () => clearTrip("round_trip") : undefined}>
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
          {field("round_trip", "per_km", "Per km")}
          {field("round_trip", "min_km_per_day", "Minimum km per day", { suffix: "km", whole: true })}
          {field("round_trip", "driver_allowance_per_day", "Driver allowance per day")}
          {field("round_trip", "night_allowance", "Night allowance")}
        </div>
      </Trip>
      <Trip title="Outstation one way" offered={priced(value.one_way.per_km)} onClear={hasValues(value.one_way) ? () => clearTrip("one_way") : undefined}>
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
          {field("one_way", "per_km", "Per km")}
          {field("one_way", "min_km_one_way", "Minimum km", { suffix: "km", whole: true })}
          {field("one_way", "driver_allowance_per_day", "Driver allowance per day")}
          {field("one_way", "extra_km_rate", "Extra km")}
        </div>
      </Trip>
      <Trip title="Local packages" offered={value.local.some((p) => priced(p.package_price))} onClear={value.local.length ? () => clearTrip("local") : undefined}>
        <div className="space-y-2.5">
          {value.local.map((p, k) => (
            <div key={p.id ?? `new-${k}`} className="rounded-lg bg-surface/60 p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-ink/80">{p.package_hours && p.package_km ? `${p.package_hours} hrs / ${p.package_km} km` : `Package ${k + 1}`}</span>
                <button type="button" onClick={() => removeLocal(k)} className="text-xs font-medium text-muted transition-colors hover:text-red-600">Remove</button>
              </div>
              <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-5">
                {(["package_hours", "package_km", "package_price", "extra_km_rate", "extra_hour_rate"] as const).map((name) => (
                  <NumField key={name} id={fid(at(`local.${k}.${name}`))} value={p[name]} error={err(`local.${k}.${name}`)} onChange={(val) => setLocal(k, name, val)}
                    {...({ package_hours: { label: "Hours", suffix: "hrs", whole: true }, package_km: { label: "Km", suffix: "km", whole: true }, package_price: { label: "Price", prefix: "₹" },
                      extra_km_rate: { label: "Extra km", prefix: "₹" }, extra_hour_rate: { label: "Extra hour", prefix: "₹" } } as const)[name]} />
                ))}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {quick.map((q) => (
              <button key={q.label} type="button" onClick={() => addLocal(q.hours, q.km)}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink/80 transition-colors hover:border-ink/20 hover:bg-surface">
                <Plus className="size-3.5" aria-hidden /> {q.hours} hrs / {q.km} km
              </button>
            ))}
            <Button type="button" variant="ghost" size="sm" onClick={() => addLocal()}><Plus aria-hidden /> {quick.length ? "Other package" : "Add a package"}</Button>
          </div>
        </div>
      </Trip>
      <Trip title="Airport transfer" offered={priced(value.airport.airport_price)} onClear={hasValues(value.airport) ? () => clearTrip("airport") : undefined}>
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
          {field("airport", "airport_price", "Transfer price")}
          {field("airport", "airport_included_km", "Km included", { suffix: "km", whole: true })}
          {field("airport", "extra_km_rate", "Extra km")}
        </div>
      </Trip>
    </div>
  );
}
