import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/*
 * Price entry pieces shared by the vendor form and the Our vehicles form: a titled block, one kind of trip
 * (offered once its main price is filled in), and a number field with a ₹ or km marker.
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
    <div className={cn("rounded-xl border", offered ? "border-line/80" : "border-dashed border-line")}>
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
        <p className="text-sm font-medium text-ink">{title}</p>
        <span className="flex items-center gap-2.5">
          {offered ? <Badge tone="green">Offered</Badge> : <span className="text-xs text-muted">Not offered</span>}
          {onClear && <button type="button" onClick={onClear} className="text-xs font-medium text-muted transition-colors hover:text-red-600">Clear</button>}
        </span>
      </div>
      <div className="border-t border-line/60 px-3.5 py-3">{children}</div>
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
