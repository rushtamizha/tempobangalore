"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";

/**
 * Seat filter on a fleet page. Every vehicle is in the page's HTML, so search engines see them all and the page stays
 * a cached static page; the buttons only hide vehicles with fewer seats.
 */
export function SeatFilter({ options, items }: { options: number[]; items: { key: string; seats: number; node: ReactNode }[] }) {
  const [min, setMin] = useState(0);
  // Older links such as /fleet/tempo-traveller?seats=17 still open with that filter on.
  useEffect(() => {
    const seats = Number(new URLSearchParams(window.location.search).get("seats"));
    if (options.includes(seats)) setMin(seats);
  }, [options]);
  const chip = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-brand-500 text-white" : "border border-line hover:border-brand-300"}`;
  return (
    <>
      <div role="group" aria-label="Filter by seats" className="mb-6 flex flex-wrap gap-2">
        <button type="button" aria-pressed={!min} onClick={() => setMin(0)} className={chip(!min)}>All</button>
        {options.map((s) => (
          <button key={s} type="button" aria-pressed={min === s} onClick={() => setMin(s)} className={chip(min === s)}>{s}+ seats</button>
        ))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.filter((i) => i.seats >= min).map((i) => <Fragment key={i.key}>{i.node}</Fragment>)}
      </div>
    </>
  );
}
