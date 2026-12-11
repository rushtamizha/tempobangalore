"use client";

import * as P from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

// All date maths runs on "YYYY-MM-DD" strings via UTC so the viewer's own timezone never shifts a day.
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export const utcDate = (d: string) => new Date(`${d}T00:00:00Z`);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => ymd(new Date(utcDate(d).getTime() + n * 86_400_000));
export const formatDay = (d: string) => {
  const dt = utcDate(d);
  return `${DAY_SHORT[dt.getUTCDay()]}, ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]!.slice(0, 3)} ${dt.getUTCFullYear()}`;
};

/** Month grid (Monday-first). `min`/`max` are inclusive "YYYY-MM-DD" bounds; `today` gets a dot. */
export function Calendar({ value, onSelect, min, max, today }: {
  value?: string; onSelect: (day: string) => void; min?: string; max?: string; today?: string;
}) {
  // With nothing picked yet, open on today's month, moved into the allowed range. Opening on `min` showed admin
  // forms January 2000 (their earliest allowed date), and a quick click saved a trip in the year 2000.
  const now = today ?? ymd(new Date());
  const [month, setMonth] = useState((value ?? (min && now < min ? min : max && now > max ? max : now)).slice(0, 7));
  useEffect(() => { if (value) setMonth(value.slice(0, 7)); }, [value]);

  const grid = useMemo(() => {
    const lead = (utcDate(`${month}-01`).getUTCDay() + 6) % 7;
    const start = addDays(`${month}-01`, -lead);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);

  const shift = (n: number) => {
    const d = utcDate(`${month}-01`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(ymd(d).slice(0, 7));
  };
  const ok = (d: string) => (!min || d >= min) && (!max || d <= max);
  const nav = "grid size-8 place-items-center rounded-lg text-ink/70 hover:bg-surface disabled:opacity-30";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} disabled={Boolean(min) && month <= min!.slice(0, 7)} aria-label="Previous month" className={nav}><ChevronLeft className="size-4" /></button>
        <p className="text-sm font-bold" aria-live="polite">{MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)}</p>
        <button type="button" onClick={() => shift(1)} disabled={Boolean(max) && month >= max!.slice(0, 7)} aria-label="Next month" className={nav}><ChevronRight className="size-4" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted">
        {WEEKDAYS.map((w) => <span key={w} className="py-1">{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-0.5" role="grid" aria-label="Choose a date">
        {grid.map((d) => {
          const enabled = ok(d);
          const sel = d === value;
          return (
            <button
              key={d}
              type="button"
              disabled={!enabled}
              onClick={() => onSelect(d)}
              aria-pressed={sel}
              aria-label={formatDay(d)}
              className={cn(
                "relative aspect-square rounded-lg text-sm font-medium transition-colors",
                d.slice(0, 7) !== month && "text-muted/50",
                enabled && !sel && "hover:bg-brand-50 hover:text-brand-700",
                !enabled && "cursor-not-allowed text-muted/30 line-through decoration-muted/30",
                sel && "bg-brand-500 text-white",
              )}
            >
              {Number(d.slice(8))}
              {d === today && !sel && <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-amber-500" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Date-only picker (popover calendar). Controlled via `value`/`onChange`, or uncontrolled with
 * `name` + `defaultValue` for plain GET filter forms (writes a hidden input).
 */
export function DatePicker({ value, defaultValue, onChange, name, placeholder = "Any date", min, max, size = "sm", "aria-label": ariaLabel, id, clearable = true }: {
  value?: string; defaultValue?: string; onChange?: (v: string) => void; name?: string; placeholder?: string;
  min?: string; max?: string; size?: "sm" | "md"; "aria-label"?: string; id?: string; clearable?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const current = value ?? inner;
  const set = (v: string) => { setInner(v); onChange?.(v); };
  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <div className="relative">
        <P.Trigger
          id={id}
          aria-label={ariaLabel}
          className={cn(
            "flex w-full items-center gap-2 rounded-[var(--ctl-r)] border border-line bg-white pr-8 pl-3 text-left outline-none transition-colors hover:border-brand-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-100 data-[state=open]:border-brand-500 data-[state=open]:ring-4 data-[state=open]:ring-brand-100",
            size === "sm" ? "h-10 text-sm" : "h-[var(--ctl-h)] text-[length:var(--ctl-fs)]",
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-[color:var(--ctl-icon)]" aria-hidden />
          <span className={cn("truncate", current ? "text-ink" : "text-muted/70")}>{current ? formatDay(current) : placeholder}</span>
        </P.Trigger>
        {clearable && current && (
          <button type="button" onClick={() => set("")} aria-label="Clear date" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink">
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <P.Portal>
        <P.Content align="start" sideOffset={6} collisionPadding={12} className="popover-anim z-[60] w-72 rounded-2xl border border-line bg-white p-3 [box-shadow:var(--pop-shadow)]">
          <Calendar value={current || undefined} min={min} max={max} today={ymd(new Date())} onSelect={(d) => { set(d); setOpen(false); }} />
        </P.Content>
      </P.Portal>
      {name && <input type="hidden" name={name} value={current} />}
    </P.Root>
  );
}
