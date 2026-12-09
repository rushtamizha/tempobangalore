"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { computeTotals } from "@/modules/crm/documents/model";
import { rupees } from "@/modules/crm/shared";
import { FormRow } from "../ui";

/** qty and rate stay in the type for documents saved before lines became amount-only; new lines leave them empty. */
export type LineValue = { label: string; detail: string; qty: number | null; rate: number | null; amount: number };
export const emptyLine = (): LineValue => ({ label: "", detail: "", qty: null, rate: null, amount: 0 });

const sum = (lines: LineValue[]) => lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

/** The discount an offer price stands for: what the lines add up to, less the offer. No offer, no discount. */
export function offerDiscount(lines: LineValue[], offer: string) {
  if (offer.trim() === "") return 0;
  return Math.max(0, Math.round((sum(lines) - Number(offer)) * 100) / 100);
}

/** The offer price to show for a saved discount (empty when there is none). */
export function offerFor(lines: LineValue[], discount: number) {
  return discount > 0 ? String(Math.round((sum(lines) - discount) * 100) / 100) : "";
}

/** Price lines for quotations and invoice drafts: what it is for, an optional detail, and the amount. No quantity. */
export function LinesEditor({ lines, onChange, errors, prefix, title = "Price lines" }: {
  lines: LineValue[]; onChange: (l: LineValue[]) => void; errors: Record<string, string>; prefix: string; title?: string;
}) {
  const update = (i: number, patch: Partial<LineValue>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch, qty: null, rate: null } : l)));
  return (
    <div className="space-y-3">
      <p className="text-[13px] font-semibold text-ink/85">{title}</p>
      {errors.lines && <p className="text-xs font-medium text-red-600" role="alert">{errors.lines}</p>}
      <ol className="space-y-3">
        {lines.map((l, i) => (
          <li key={i} className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface/30 p-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_9rem_auto] md:items-end">
            <FormRow label={`Line ${i + 1}`} htmlFor={`${prefix}-lines.${i}.label`} error={errors[`lines.${i}.label`]}>
              <Input id={`${prefix}-lines.${i}.label`} value={l.label} maxLength={200} placeholder="What the customer pays for" onChange={(e) => update(i, { label: e.target.value })} />
            </FormRow>
            <FormRow label="Detail (optional)" htmlFor={`${prefix}-lines.${i}.detail`}>
              <Input id={`${prefix}-lines.${i}.detail`} value={l.detail} maxLength={200} placeholder="20 to 21 Dec, 2 days" onChange={(e) => update(i, { detail: e.target.value })} />
            </FormRow>
            <FormRow label="Amount ₹" htmlFor={`${prefix}-lines.${i}.amount`} error={errors[`lines.${i}.amount`]}>
              <Input id={`${prefix}-lines.${i}.amount`} type="number" min={0} step="any" inputMode="decimal" value={l.amount || ""} onChange={(e) => update(i, { amount: Number(e.target.value || 0) })} />
            </FormRow>
            <div className="flex justify-end md:pb-1">
              <Button type="button" variant="danger-ghost" size="sm" disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>
                <Trash2 aria-hidden /> <span className="md:sr-only">Remove</span>
              </Button>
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

/** Offer price instead of a discount figure: staff type the lower price and the discount follows from it. */
export function OfferPriceField({ id, value, onChange, error, beforeGst }: { id: string; value: string; onChange: (offer: string) => void; error?: string; beforeGst: boolean }) {
  return (
    <FormRow label={`Offer price (optional${beforeGst ? ", before GST" : ""})`} htmlFor={id} error={error} help="Type the lower price if you give a discount.">
      <Input id={id} type="number" min={0} step="any" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </FormRow>
  );
}

/** Live totals: amounts are before GST; GST is added on top when the business is registered. */
export function TotalsPreview({ lines, discount, registered, rate, intraState = true }: { lines: LineValue[]; discount: number; registered: boolean; rate: number; intraState?: boolean }) {
  const t = computeTotals(lines.map((l) => ({ label: l.label, amount: l.amount })), discount, { registered, rate, intraState });
  const rows: [string, number][] = [
    ["Amount", t.subtotal],
    ...(t.discount ? [["Offer discount", -t.discount] as [string, number]] : []),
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
      <div className="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt className="font-semibold">Final amount</dt><dd className="font-semibold tabular-nums">{rupees(t.total)}</dd></div>
      {!registered && <p className="pt-1 text-xs text-muted">No GST is added. Switch GST on in Billing details once the business is registered.</p>}
    </dl>
  );
}
