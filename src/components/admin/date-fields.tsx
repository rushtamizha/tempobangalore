"use client";

import { X } from "lucide-react";
import { DateTimeInput } from "@/components/booking/datetime-input";
import { DatePicker, formatDay } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";

/*
 * Date fields for admin forms: the same calendar pickers the website uses, never the browser's own date box.
 * Records are often entered after the fact, so past dates stay open unless a field sets its own range.
 */

/** A day, "YYYY-MM-DD", picked from the calendar. */
export function DateField({ id, value, onChange, min, max, clearable = false, placeholder = "Pick a date", disabled = false }: {
  id: string; value: string; onChange: (v: string) => void; min?: string; max?: string; clearable?: boolean; placeholder?: string; disabled?: boolean;
}) {
  if (disabled) return <Input id={id} value={value ? formatDay(value) : ""} readOnly disabled />;
  return <DatePicker id={id} size="md" value={value} onChange={onChange} min={min} max={max} clearable={clearable} placeholder={placeholder} />;
}

/** A day and a time, "YYYY-MM-DDTHH:mm" in IST, picked from the calendar and 15-minute slots (a sheet on phones). */
export function DateTimeField({ id, value, onChange, title = "Pick the date and time", min, max, clearable = false }: {
  id: string; value: string; onChange: (v: string) => void; title?: string; min?: string; max?: string; clearable?: boolean;
}) {
  return (
    <div className="relative">
      <DateTimeInput inputProps={{ id }} title={title} value={value || undefined} onChange={onChange}
        min={min || "2000-01-01T00:00"} max={max || "2100-12-31T23:45"} />
      {clearable && value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear the date and time"
          className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
