"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Category, VehicleModel } from "@/modules/content/types";
import type { FareResult } from "@/modules/fares/engine";
import { VehicleResultCard } from "./vehicle-card";

export interface Result { model: VehicleModel; fare: FareResult }

/**
 * The vehicles for this trip, cheapest first. No filter panel: the customer only switches between Tempo Traveller and
 * Urbania, and the group size they gave hides vehicles that are too small until they ask to see every size.
 */
export function ResultsView({ results, categories, initialClass, initialSeats }: {
  results: Result[]; categories: Category[]; initialClass?: string; initialSeats?: number;
}) {
  const [cls, setCls] = useState(initialClass ?? "");
  const [seats, setSeats] = useState(initialSeats ?? 0);

  const shown = useMemo(() => {
    const cat = categories.find((c) => c.slug === cls);
    return results
      .filter(({ model: m }) => (!cat || m.category_id === cat.id) && (!seats || m.seats >= seats))
      .sort((a, b) => {
        const pa = a.fare.kind === "priced" ? a.fare.total : Infinity;
        const pb = b.fare.kind === "priced" ? b.fare.total : Infinity;
        return pa - pb || a.model.seats - b.model.seats;
      });
  }, [results, categories, cls, seats]);

  const classes = [{ slug: "", name: "All" }, ...categories.filter((c) => results.some((r) => r.model.category_id === c.id))];
  const catName = (id: string) => categories.find((c) => c.id === id)?.name;
  const allSizes = <button type="button" onClick={() => setSeats(0)} className="font-semibold text-brand-600 hover:underline">Show all sizes</button>;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Vehicle class" className="inline-flex rounded-xl bg-surface p-1">
          {classes.map((c) => (
            <button key={c.slug} type="button" aria-pressed={cls === c.slug} onClick={() => setCls(c.slug)}
              className={cn("rounded-lg px-4 py-2 text-sm font-semibold transition-colors", cls === c.slug ? "bg-white text-brand-600 ring-1 ring-line" : "text-muted hover:text-ink")}>
              {c.name}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted" aria-live="polite">
          <strong className="text-ink">{shown.length}</strong> vehicle{shown.length === 1 ? "" : "s"}
          {seats > 0 && <> for {seats} or more people · {allSizes}</>}
        </p>
      </div>
      {shown.length
        ? shown.map((r, i) => <VehicleResultCard key={r.model.id} model={r.model} fare={r.fare} categoryName={catName(r.model.category_id)} priority={i === 0} />)
        : <div className="card p-10 text-center text-muted">No vehicle in this class seats {seats} people. {allSizes}</div>}
    </div>
  );
}
