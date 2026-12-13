"use client";

import { useMemo, useState } from "react";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Category, VehicleModel } from "@/modules/content/types";
import type { FareResult } from "@/modules/fares/engine";
import { VehicleResultCard } from "./vehicle-card";

export interface Result { model: VehicleModel; fare: FareResult }

/**
 * The vehicles for this trip, cheapest first. No filter panel: the customer only switches between vehicle classes,
 * and the group size they gave hides vehicles that are too small until they ask to see every size. A class with no
 * vehicle on the site yet gives its fares on request: the enquiry is already saved, so the panel offers a call.
 */
export function ResultsView({ results, categories, initialClass, initialSeats, phone }: {
  results: Result[]; categories: Category[]; initialClass?: string; initialSeats?: number; phone: string;
}) {
  const [cls, setCls] = useState(initialClass ?? "");
  const [seats, setSeats] = useState(initialSeats ?? 0);

  const shown = useMemo(() => {
    const cat = categories.find((c) => c.slug === cls);
    return results
      .filter(({ model: m }) => (!cat || m.category_id === cat.id) && (!seats || m.seats >= seats))
      .sort((a, b) => {
        // Cheapest first: a fare, or the least a trip can cost while its distance is confirmed. On request last.
        const price = ({ fare: f }: (typeof results)[number]) => (f.kind === "priced" ? f.total : f.rate?.minimumTotal ?? Infinity);
        return price(a) - price(b) || a.model.seats - b.model.seats;
      });
  }, [results, categories, cls, seats]);

  const priced = (c: Category) => results.some((r) => r.model.category_id === c.id);
  const chosen = categories.find((c) => c.slug === cls);
  const onRequest = chosen && !priced(chosen) ? chosen : undefined;
  // The class the customer picked stays in the switcher even when it has no vehicle to list.
  const classes = [{ slug: "", name: "All" }, ...categories.filter((c) => priced(c) || c.slug === initialClass)];
  const catName = (id: string) => categories.find((c) => c.id === id)?.name;
  const allSizes = <button type="button" onClick={() => setSeats(0)} className="font-semibold text-brand-600 hover:underline">Show all sizes</button>;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Vehicle class" className="inline-flex max-w-full flex-wrap rounded-xl bg-surface p-1">
          {classes.map((c) => (
            <button key={c.slug} type="button" aria-pressed={cls === c.slug} onClick={() => setCls(c.slug)}
              className={cn("rounded-lg px-4 py-2 text-sm font-semibold transition-colors", cls === c.slug ? "bg-white text-brand-600 ring-1 ring-line" : "text-muted hover:text-ink")}>
              {c.name}
            </button>
          ))}
        </div>
        {!onRequest && (
          <p className="text-sm text-muted" aria-live="polite">
            <strong className="text-ink">{shown.length}</strong> vehicle{shown.length === 1 ? "" : "s"}
            {seats > 0 && <> for {seats} or more people · {allSizes}</>}
          </p>
        )}
      </div>
      {onRequest ? (
        <div className="card space-y-5 p-6 sm:p-8">
          <div>
            <h2 className="text-xl font-bold">{onRequest.name} fares are on request</h2>
            <p className="mt-2 text-muted">We have your trip details. Call us for a {onRequest.name} fare, or compare the vehicles we can price online.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12"><a href={`tel:${phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call {phone}</a></Button>
            {results.length > 0 && <Button type="button" size="lg" variant="outline" className="h-12" onClick={() => setCls("")}>Compare other vehicles</Button>}
          </div>
        </div>
      ) : shown.length
        ? shown.map((r, i) => <VehicleResultCard key={r.model.id} model={r.model} fare={r.fare} categoryName={catName(r.model.category_id)} priority={i === 0} />)
        : <div className="card p-10 text-center text-muted">No vehicle in this class seats {seats} people. {allSizes}</div>}
    </div>
  );
}
