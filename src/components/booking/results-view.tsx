"use client";

import { SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Category, VehicleModel } from "@/modules/content/types";
import type { FareResult } from "@/modules/fares/engine";
import { VehicleResultCard } from "./vehicle-card";

export interface Result { model: VehicleModel; fare: FareResult }
interface Filters { q: string; ac: "any" | "ac" | "non_ac"; seats: number; cls: string; tier: "any" | "luxury" | "normal"; amenities: string[]; maxPrice: number | null; sort: "price" | "seats" }

export function ResultsView({ results, categories, initialClass, initialSeats }: {
  results: Result[]; categories: Category[]; initialClass?: string; initialSeats?: number;
}) {
  const allAmenities = useMemo(() => [...new Set(results.flatMap((r) => r.model.amenities))].sort(), [results]);
  const maxTotal = Math.max(0, ...results.map((r) => (r.fare.kind === "priced" ? r.fare.total : 0)));
  const [f, setF] = useState<Filters>({ q: "", ac: "any", seats: initialSeats ?? 0, cls: initialClass ?? "", tier: "any", amenities: [], maxPrice: null, sort: "price" });
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));

  const filtered = useMemo(() => {
    const cat = categories.find((c) => c.slug === f.cls);
    return results
      .filter(({ model: m, fare }) =>
        (!f.q || m.name.toLowerCase().includes(f.q.toLowerCase())) &&
        (f.ac === "any" || (f.ac === "ac") === m.is_ac) &&
        (!f.seats || m.seats >= f.seats) &&
        (!cat || m.category_id === cat.id) &&
        (f.tier === "any" || (f.tier === "luxury") === m.is_luxury) &&
        f.amenities.every((a) => m.amenities.includes(a)) &&
        (f.maxPrice === null || (fare.kind === "priced" && fare.total <= f.maxPrice)))
      .sort((a, b) => {
        if (f.sort === "seats") return a.model.seats - b.model.seats;
        const pa = a.fare.kind === "priced" ? a.fare.total : Infinity;
        const pb = b.fare.kind === "priced" ? b.fare.total : Infinity;
        return pa - pb || a.model.seats - b.model.seats;
      });
  }, [results, categories, f]);

  const panel = (
    <div className="space-y-5 text-sm">
      <label className="block"><span className="mb-1.5 block font-semibold">Search</span>
        <Input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="e.g. 17 seater" /></label>
      <div><span className="mb-1.5 block font-semibold">Vehicle class</span>
        <Select size="sm" aria-label="Vehicle class" value={f.cls} onValueChange={(v) => set("cls", v)}
          options={[{ value: "", label: "All classes" }, ...categories.map((c) => ({ value: c.slug, label: c.name }))]} /></div>
      <div><span className="mb-1.5 block font-semibold">Minimum seats</span>
        <Select size="sm" aria-label="Minimum seats" value={String(f.seats)} onValueChange={(v) => set("seats", Number(v))}
          options={[{ value: "0", label: "Any" }, ...[...new Set(results.map((r) => r.model.seats))].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n}+ seats` }))]} /></div>
      <fieldset><legend className="mb-1.5 font-semibold">Air conditioning</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1">
          {(["any", "ac", "non_ac"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={f.ac === v} onClick={() => set("ac", v)} className={`rounded-lg py-2 font-semibold ${f.ac === v ? "bg-white text-brand-600 shadow-sm" : "text-muted"}`}>{v === "any" ? "Any" : v === "ac" ? "AC" : "Non-AC"}</button>
          ))}
        </div></fieldset>
      <fieldset><legend className="mb-1.5 font-semibold">Comfort</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1">
          {(["any", "normal", "luxury"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={f.tier === v} onClick={() => set("tier", v)} className={`rounded-lg py-2 font-semibold capitalize ${f.tier === v ? "bg-white text-brand-600 shadow-sm" : "text-muted"}`}>{v}</button>
          ))}
        </div></fieldset>
      {maxTotal > 0 && (
        <label className="block"><span className="mb-1.5 flex justify-between font-semibold">Max price <span className="font-normal text-muted">{f.maxPrice ? `₹${f.maxPrice.toLocaleString("en-IN")}` : "Any"}</span></span>
          <input type="range" min={0} max={maxTotal} step={500} value={f.maxPrice ?? maxTotal} onChange={(e) => set("maxPrice", Number(e.target.value) >= maxTotal ? null : Number(e.target.value))} className="w-full accent-brand-500" /></label>
      )}
      {allAmenities.length > 0 && (
        <fieldset><legend className="mb-1.5 font-semibold">Amenities</legend>
          <div className="flex flex-wrap gap-1.5">
            {allAmenities.map((a) => {
              const on = f.amenities.includes(a);
              return <button key={a} type="button" aria-pressed={on} onClick={() => set("amenities", on ? f.amenities.filter((x) => x !== a) : [...f.amenities, a])} className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line"}`}>{a}</button>;
            })}
          </div></fieldset>
      )}
      <Button variant="ghost" size="sm" onClick={() => setF({ q: "", ac: "any", seats: 0, cls: "", tier: "any", amenities: [], maxPrice: null, sort: f.sort })}>Reset filters</Button>
    </div>
  );

  const catName = (id: string) => categories.find((c) => c.id === id)?.name;
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="card sticky top-24 p-5">{panel}</div>
      </aside>
      <div className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted" aria-live="polite"><strong className="text-ink">{filtered.length}</strong> of {results.length} vehicles</p>
          <div className="flex items-center gap-2">
            <div className="w-40">
              <Select size="sm" aria-label="Sort by" value={f.sort} onValueChange={(v) => set("sort", v as Filters["sort"])}
                options={[{ value: "price", label: "Lowest price" }, { value: "seats", label: "Fewest seats" }]} />
            </div>
            <Dialog>
              <DialogTrigger asChild><Button variant="outline" size="sm" className="h-10 lg:hidden"><SlidersHorizontal aria-hidden /> Filters</Button></DialogTrigger>
              <DialogContent title="Filter vehicles" side="bottom">{panel}</DialogContent>
            </Dialog>
          </div>
        </div>
        {filtered.length ? filtered.map((r, i) => <VehicleResultCard key={r.model.id} model={r.model} fare={r.fare} categoryName={catName(r.model.category_id)} priority={i === 0} />) : (
          <div className="card p-10 text-center text-muted">No vehicles match these filters.</div>
        )}
      </div>
    </div>
  );
}
