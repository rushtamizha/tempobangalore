"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils";
import {
  RANGES, changeVs, formatAxis, formatDay, formatValue, stepFor, type Metric, type MetricKey, type Range,
} from "@/modules/crm/analytics-shared";

/** Gridline intervals on the value axis. */
const INTERVALS = 4;

/** A round step for the value axis: 1, 2 or 5 times a power of ten (whole numbers for counts). */
function niceStep(raw: number, money: boolean) {
  if (raw <= 0) return money ? 1000 : 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
  return money ? step : Math.max(1, Math.ceil(step));
}

/**
 * Overview analytics: one tab per metric with its total and the change on the period before, and a line chart
 * of the selected metric below. The period is a link (?range=), so the server loads the numbers for it.
 */
export function OverviewAnalytics({ metrics, range }: { metrics: Metric[]; range: Range }) {
  const [active, setActive] = useState<MetricKey>(metrics[0]!.key);
  const metric = metrics.find((m) => m.key === active) ?? metrics[0]!;
  const per = stepFor(range) === 7 ? "week" : "day";

  return (
    <section aria-labelledby="analytics-h" className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line px-4 py-3 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <h2 id="analytics-h" className="text-sm font-semibold text-ink sm:text-[15px]">Analytics</h2>
          <p className="mt-0.5 text-xs text-muted">Last {range} days, India time. Test records are not counted.</p>
        </div>
        <nav aria-label="Period" className="flex shrink-0 gap-0.5 rounded-lg bg-white p-0.5 ring-1 ring-line">
          {RANGES.map((r) => (
            <Link key={r} href={`/admin?range=${r}`} scroll={false} aria-current={r === range ? "page" : undefined}
              className={cn("rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors",
                r === range ? "bg-surface text-ink ring-1 ring-line" : "text-muted hover:bg-surface hover:text-ink")}>
              {r} days
            </Link>
          ))}
        </nav>
      </header>

      <div role="tablist" aria-label="What the chart shows" className="flex overflow-x-auto border-b border-line">
        {metrics.map((m) => {
          const on = m.key === active;
          const c = changeVs(m.total, m.previous);
          const Icon = c.dir === "up" ? ArrowUp : c.dir === "down" ? ArrowDown : Minus;
          return (
            <button key={m.key} type="button" role="tab" aria-selected={on} aria-controls="analytics-chart" title={`${m.hint}. Previous ${range} days: ${formatValue(m.previous, m.money)}`} onClick={() => setActive(m.key)}
              className={cn("relative min-w-36 flex-1 border-r border-line px-4 py-3 text-left transition-colors last:border-r-0 sm:px-5 sm:py-4",
                on ? "bg-white" : "bg-surface/60 hover:bg-surface")}>
              {on && <span className="absolute inset-x-0 top-0 h-0.5 bg-brand-600" aria-hidden />}
              <span className={cn("block text-xs sm:text-sm", on ? "font-medium text-ink" : "text-muted")}>{m.label}</span>
              <span className="mt-1 block text-xl font-semibold text-ink tabular-nums sm:text-2xl">{formatValue(m.total, m.money)}</span>
              <span className={cn("mt-1 flex items-center gap-1 text-xs", c.dir === "up" ? "text-emerald-700" : c.dir === "down" ? "text-red-600" : "text-muted")}>
                <Icon className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{c.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div id="analytics-chart" role="tabpanel" aria-label={`${metric.label} chart`} className="px-4 pt-4 pb-4 sm:px-5 sm:pt-5">
        <p className="mb-3 text-xs text-muted">{metric.hint}, per {per}</p>
        <LineChart key={metric.key} metric={metric} range={range} />
      </div>
    </section>
  );
}

function LineChart({ metric, range }: { metric: Metric; range: Range }) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const pts = metric.points;
  const n = pts.length;
  const values = pts.map((p) => p.value);
  const step = niceStep(Math.max(0, ...values) / INTERVALS, metric.money);
  const top = step * INTERVALS;
  const min = Math.min(0, ...values); // a day with more refunds than payments goes below zero
  const low = min < 0 ? -Math.ceil(-min / step) * step : 0;
  const grid: number[] = [];
  for (let v = low; v <= top + step / 2; v += step) grid.push(v);

  // Percent positions; the SVG stretches to the box and HTML labels sit on top, so text never distorts.
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => ((top - v) / (top - low)) * 100;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${(x(i) * 10).toFixed(2)},${(y(p.value) * 3).toFixed(2)}`).join(" ");
  const base = (y(0) * 3).toFixed(2);
  const area = `${line} L1000,${base} L0,${base} Z`;
  // Six dates under the chart on wider screens, three on phones so they never collide.
  const wide = new Set(Array.from({ length: 6 }, (_, k) => Math.round(((n - 1) * k) / 5)));
  const narrow = new Set([0, Math.round((n - 1) / 2), n - 1]);
  const ticks = [...new Set([...wide, ...narrow])].sort((a, b) => a - b);
  const weekly = stepFor(range) === 7;

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    setHover(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const h = hover !== null ? pts[hover] : undefined;

  return (
    <div className="pr-12 sm:pr-14">
      <div ref={box} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} className="relative h-52 touch-pan-y sm:h-64">
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {grid.map((v) => (
            <line key={v} x1="0" x2="1000" y1={y(v) * 3} y2={y(v) * 3} stroke="currentColor" vectorEffect="non-scaling-stroke"
              className={v === 0 ? "text-line" : "text-line/70"} strokeDasharray={v === 0 ? undefined : "4 4"} />
          ))}
          <path d={area} className="fill-brand-600/10" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="text-brand-600" />
        </svg>
        {grid.map((v) => (
          <span key={v} aria-hidden className="absolute -right-12 w-11 -translate-y-1/2 text-right text-[11px] text-muted tabular-nums sm:-right-14 sm:w-13" style={{ top: `${y(v)}%` }}>
            {formatAxis(v, metric.money)}
          </span>
        ))}
        {h && hover !== null && (
          <>
            <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-ink/25" style={{ left: `${x(hover)}%` }} />
            <span aria-hidden className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-600" style={{ left: `${x(hover)}%`, top: `${y(h.value)}%` }} />
            <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line bg-white px-3 py-2 text-xs whitespace-nowrap" style={{ left: `${Math.min(85, Math.max(15, x(hover)))}%` }}>
              <p className="text-muted">{weekly ? `Week to ${formatDay(h.date)}` : formatDay(h.date, { weekday: "short", day: "numeric", month: "short" })}</p>
              <p className="mt-0.5 text-sm font-semibold text-ink tabular-nums">{formatValue(h.value, metric.money)}</p>
            </div>
          </>
        )}
      </div>
      <div aria-hidden className="relative mt-2 h-4 text-[11px] text-muted">
        {ticks.map((i) => (
          <span key={i} className={cn("absolute whitespace-nowrap", i === n - 1 ? "-translate-x-full" : i > 0 && "-translate-x-1/2",
            !narrow.has(i) && "hidden sm:block", !wide.has(i) && "sm:hidden")} style={{ left: `${x(i)}%` }}>
            {formatDay(pts[i]!.date)}
          </span>
        ))}
      </div>
      <p className="sr-only">{`${metric.label}: ${formatValue(metric.total, metric.money)} in the last ${range} days.`}</p>
    </div>
  );
}
