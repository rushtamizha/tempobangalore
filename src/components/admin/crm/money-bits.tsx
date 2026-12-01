import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Pieces shared by the money screens (invoices, customer payments, vendor payments):
 * the period label, the period shortcuts and the strip of totals at the top.
 */

export type Period = { from: string; to: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (date: string, year = true) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year && { year: "numeric" }), timeZone: "UTC" });

/** "1 Nov – 30 Nov 2026". The first date shows its year only when the two years differ. */
export const periodLabel = (r: Period) => `${day(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4))} – ${day(r.to)}`;

/** This month, last month and this financial year (April to March), in India time. */
export function periodPresets(): (Period & { label: string })[] {
  const now = new Date(Date.now() + 330 * 60_000);
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  const fy = m >= 3 ? y : y - 1;
  return [
    { label: "This month", from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) },
    { label: "Last month", from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) },
    { label: "This financial year", from: `${fy}-04-01`, to: `${fy + 1}-03-31` },
  ];
}

/** One-click periods above a list's filters. `href` builds the link for a period. */
export function PeriodPresets({ range, href }: { range: Period; href: (p: Period) => string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 bg-surface/30 px-3 pt-3">
      <span className="text-xs text-muted">Period:</span>
      {periodPresets().map((p) => {
        const on = p.from === range.from && p.to === range.to;
        return (
          <Link key={p.label} href={href(p)} aria-current={on ? "true" : undefined}
            className={cn("rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors", on ? "border-brand-600 bg-brand-50/60 text-brand-700" : "border-line bg-white text-ink/80 hover:border-ink/20 hover:bg-surface")}>
            {p.label}
          </Link>
        );
      })}
    </div>
  );
}

export type Stat = { label: string; value: ReactNode; sub?: ReactNode; href?: string; warn?: boolean };

const LG_COLS: Record<number, string> = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" };

/** A row of totals in one card. Two to a row on phones; a tile with `href` opens that view. */
export function StatStrip({ label, stats }: { label: string; stats: Stat[] }) {
  return (
    <section aria-label={label} className="overflow-hidden rounded-2xl border border-line/80 bg-white">
      <dl className={cn("grid grid-cols-2 gap-px bg-line/70", LG_COLS[stats.length])}>
        {stats.map((s) => (
          <div key={s.label} className={cn("relative bg-white px-4 py-3.5 sm:px-5 [&:last-child:nth-child(odd)]:col-span-2 lg:[&:last-child:nth-child(odd)]:col-span-1",
            s.href && "transition-colors hover:bg-surface/60")}>
            <dt className="text-xs text-muted">{s.href ? <Link href={s.href} className="after:absolute after:inset-0">{s.label}</Link> : s.label}</dt>
            <dd className={cn("mt-1 text-lg font-semibold tabular-nums sm:text-xl", s.warn ? "text-amber-700" : "text-ink")}>{s.value}</dd>
            {s.sub && <dd className="mt-0.5 text-xs text-muted">{s.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
