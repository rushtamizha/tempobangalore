"use client";

import { CalendarClock, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addDays, Calendar, DAY_SHORT, MONTHS, utcDate as utc } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { cn, isoToISTLocal } from "@/lib/utils";

/**
 * Custom date-time picker: a calendar plus grouped 15-minute time slots in one popover.
 * Values are "YYYY-MM-DDTHH:mm" in IST (same contract as before); min/max disable out-of-window days and slots.
 * All date maths is done on plain date strings via UTC so the viewer's own timezone never shifts a day.
 */
const SLOTS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
const PERIODS = [
  { label: "Early morning", icon: Moon, from: "00:00", to: "05:45" },
  { label: "Morning", icon: Sunrise, from: "06:00", to: "11:45" },
  { label: "Afternoon", icon: Sun, from: "12:00", to: "16:45" },
  { label: "Evening & night", icon: Sunset, from: "17:00", to: "23:45" },
];

function time12(t: string) {
  const [h, m] = t.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Trigger label; the weekday is dropped when the field is narrow (container query) so the date never truncates. */
function Label({ v }: { v: string }) {
  const [d, t] = v.split("T") as [string, string];
  const dt = utc(d);
  return (
    <>
      <span className="hidden @min-[12rem]:inline">{DAY_SHORT[dt.getUTCDay()]}, </span>
      {dt.getUTCDate()} {MONTHS[dt.getUTCMonth()]!.slice(0, 3)} · {time12(t)}
    </>
  );
}

export function DateTimeInput({ value, onChange, onBlur, min, max, inputProps, title = "Select date & time", timeLabel = "Time" }: {
  value: string | undefined;
  onChange: (v: string) => void;
  onBlur?: () => void;
  min?: string;
  max?: string;
  inputProps: Record<string, unknown> & { id: string };
  title?: string;
  timeLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const today = isoToISTLocal(new Date().toISOString()).slice(0, 10);
  const minDay = min?.slice(0, 10) ?? today;
  const maxDay = max?.slice(0, 10);
  const [day, setDay] = useState<string | undefined>(value?.slice(0, 10));
  const slotsRef = useRef<HTMLDivElement>(null);

  // Re-sync when the form changes the value from outside (e.g. return cleared after pickup moved).
  useEffect(() => {
    setDay(value?.slice(0, 10));
  }, [value]);

  const inRange = (v: string) => (!min || v >= min) && (!max || v <= max);
  const dayOk = (d: string) => d >= minDay && (!maxDay || d <= maxDay);

  const pickDay = (d: string) => {
    setDay(d);
    // Keep the chosen time if still valid on the new day, otherwise suggest the first sensible slot.
    const keep = value?.slice(11);
    const next = keep && inRange(`${d}T${keep}`) ? keep : SLOTS.find((t) => t >= "09:00" && inRange(`${d}T${t}`)) ?? SLOTS.find((t) => inRange(`${d}T${t}`));
    if (next) onChange(`${d}T${next}`);
  };

  // Bring the selected (or first available) slot into view when the popover opens or the day changes.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = slotsRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? slotsRef.current?.querySelector<HTMLElement>("button:not(:disabled)");
      el?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(id);
  }, [open, day]);

  const quick = [
    { label: "Today", d: today },
    { label: "Tomorrow", d: addDays(today, 1) },
    { label: "This weekend", d: addDays(today, (6 - utc(today).getUTCDay() + 7) % 7 || 7) },
  ].filter((q) => dayOk(q.d));

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) onBlur?.(); }}>
      <DialogTrigger asChild>
        <button
          type="button"
          {...inputProps}
          className={cn(
            "@container flex h-[var(--ctl-h)] w-full items-center gap-2.5 rounded-[var(--ctl-r)] border border-line bg-white pr-3 pl-3.5 text-left text-[length:var(--ctl-fs)] transition-colors hover:border-brand-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none aria-[invalid=true]:border-red-400 aria-[invalid=true]:bg-red-50/40",
            open && "border-brand-500 ring-4 ring-brand-100",
          )}
        >
          <CalendarClock className="size-4 shrink-0 text-[color:var(--ctl-icon)]" aria-hidden />
          <span className={cn("truncate", value ? "text-ink" : "text-muted/70")}>{value ? <Label v={value} /> : <><span className="@min-[10rem]:hidden">Date & time</span><span className="hidden @min-[10rem]:inline">Select date & time</span></>}</span>
        </button>
      </DialogTrigger>
      <DialogContent title={title} description="All times are India Standard Time (IST)." side="bottom" className="dialog-anim sm:max-w-2xl">
          {quick.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={() => pickDay(q.d)}
                  className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", day === q.d ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-ink/70 hover:border-brand-300 hover:bg-brand-50")}>
                  {q.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-[1fr_13rem]">
            <Calendar value={day} onSelect={pickDay} min={minDay} max={maxDay} today={today} />

            {/* Time slots */}
            <div className="flex min-h-0 flex-col border-t border-line pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
              <p className="mb-2 text-sm font-bold">{timeLabel}</p>
              {!day ? (
                <p className="text-xs text-muted">Pick a date first.</p>
              ) : (
                <div ref={slotsRef} className="max-h-56 space-y-3 overflow-y-auto pr-1 sm:max-h-[19rem]">
                  {PERIODS.map((p) => {
                    const slots = SLOTS.filter((t) => t >= p.from && t <= p.to);
                    if (!slots.some((t) => inRange(`${day}T${t}`))) return null;
                    return (
                      <div key={p.label}>
                        <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold tracking-wide text-muted uppercase"><p.icon className="size-3 text-amber-500" aria-hidden />{p.label}</p>
                        <div className="grid grid-cols-3 gap-1 sm:grid-cols-2">
                          {slots.map((t) => {
                            const v = `${day}T${t}`;
                            const sel = value === v;
                            return (
                              <button key={t} type="button" disabled={!inRange(v)} aria-pressed={sel}
                                onClick={() => { onChange(v); setOpen(false); onBlur?.(); }}
                                className={cn("rounded-lg border px-1 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:hidden",
                                  sel ? "border-brand-500 bg-brand-500 text-white" : "border-line text-ink/80 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700")}>
                                {time12(t)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
    </Dialog>
  );
}

export function minPickupLocal(leadHours = 3) {
  const d = new Date(Date.now() + leadHours * 3_600_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return isoToISTLocal(d.toISOString());
}

export function addDaysLocal(local: string, days: number) {
  return isoToISTLocal(new Date(new Date(`${local}:00+05:30`).getTime() + days * 86_400_000).toISOString());
}
