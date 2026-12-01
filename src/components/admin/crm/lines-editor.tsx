"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { computeTotals } from "@/modules/crm/documents/model";
import { rupees } from "@/modules/crm/shared";
import { FormRow } from "../ui";

export type LineValue = { label: string; detail: string; qty: number | null; rate: number | null; amount: number };
export const emptyLine = (): LineValue => ({ label: "", detail: "", qty: null, rate: null, amount: 0 });

const toNum = (s: string) => (s === "" ? null : Number(s));

/** Price lines for quotations and invoice drafts. Quantity × rate fills the amount; the amount can also be typed. */
export function LinesEditor({ lines, onChange, errors, prefix, title = "Price lines" }: {
  lines: LineValue[]; onChange: (l: LineValue[]) => void; errors: Record<string, string>; prefix: string; title?: string;
}) {
  const update = (i: number, patch: Partial<LineValue>) => {
    const next = lines.map((l, j) => {
      if (j !== i) return l;
      const merged = { ...l, ...patch };
      if (("qty" in patch || "rate" in patch) && merged.qty != null && merged.rate != null) merged.amount = Math.round(merged.qty * merged.rate * 100) / 100;
      return merged;
    });
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <p className="text-[13px] font-semibold text-ink/85">{title}</p>
      {errors.lines && <p className="text-xs font-medium text-red-600" role="alert">{errors.lines}</p>}
      <ol className="space-y-3">
        {lines.map((l, i) => (
          <li key={i} className="rounded-xl border border-line/80 bg-surface/30 p-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)]">
              <FormRow label={`Line ${i + 1}`} htmlFor={`${prefix}-lines.${i}.label`} error={errors[`lines.${i}.label`]}>
                <Input id={`${prefix}-lines.${i}.label`} value={l.label} maxLength={200} placeholder="What the customer pays for" onChange={(e) => update(i, { label: e.target.value })} />
              </FormRow>
              <FormRow label="Detail (optional)" htmlFor={`${prefix}-lines.${i}.detail`}>
                <Input id={`${prefix}-lines.${i}.detail`} value={l.detail} maxLength={200} placeholder="750 km × ₹26 per km" onChange={(e) => update(i, { detail: e.target.value })} />
              </FormRow>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-[repeat(3,minmax(0,9rem))_auto] md:items-end">
              <FormRow label="Qty" htmlFor={`${prefix}-lines.${i}.qty`}>
                <Input id={`${prefix}-lines.${i}.qty`} type="number" min={0} step="any" inputMode="decimal" value={l.qty ?? ""} onChange={(e) => update(i, { qty: toNum(e.target.value) })} />
              </FormRow>
              <FormRow label="Rate ₹" htmlFor={`${prefix}-lines.${i}.rate`}>
                <Input id={`${prefix}-lines.${i}.rate`} type="number" min={0} step="any" inputMode="decimal" value={l.rate ?? ""} onChange={(e) => update(i, { rate: toNum(e.target.value) })} />
              </FormRow>
              <FormRow label="Amount ₹" htmlFor={`${prefix}-lines.${i}.amount`} error={errors[`lines.${i}.amount`]}>
                <Input id={`${prefix}-lines.${i}.amount`} type="number" min={0} step="any" inputMode="decimal" value={l.amount} onChange={(e) => update(i, { amount: Number(e.target.value || 0) })} />
              </FormRow>
              <div className="col-span-3 flex justify-end md:col-span-1">
                <Button type="button" variant="danger-ghost" size="sm" disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>
                  <Trash2 aria-hidden /> Remove
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, emptyLine()])} disabled={lines.length >= 30}>
        <Plus aria-hidden /> Add line
      </Button>
    </div>
  );
}

/** Live totals: amounts are before GST; GST is added on top when the business is registered. */
export function TotalsPreview({ lines, discount, registered, rate, intraState = true }: { lines: LineValue[]; discount: number; registered: boolean; rate: number; intraState?: boolean }) {
  const t = computeTotals(lines.map((l) => ({ label: l.label, amount: l.amount })), discount, { registered, rate, intraState });
  const rows: [string, number][] = [
    ["Lines add up to", t.subtotal],
    ...(t.discount ? [["Discount", -t.discount] as [string, number]] : []),
    ...(registered ? [["Before GST", t.taxable] as [string, number]] : []),
    ...(t.cgst ? [[`CGST ${rate / 2}%`, t.cgst] as [string, number], [`SGST ${rate / 2}%`, t.sgst] as [string, number]] : []),
    ...(t.igst ? [[`IGST ${rate}%`, t.igst] as [string, number]] : []),
    ...(t.roundOff ? [["Round off", t.roundOff] as [string, number]] : []),
  ];
  return (
    <dl className="space-y-1.5 rounded-xl bg-surface/60 p-3 text-sm">
      {rows.map(([k, val]) => (
        <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-medium tabular-nums">{val < 0 ? `− ${rupees(-val)}` : rupees(val)}</dd></div>
      ))}
      <div className="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt className="font-semibold">Total</dt><dd className="font-bold tabular-nums">{rupees(t.total)}</dd></div>
      {!registered && <p className="pt-1 text-xs text-muted">No GST is added. Switch GST on in Billing details once the business is registered.</p>}
    </dl>
  );
}
