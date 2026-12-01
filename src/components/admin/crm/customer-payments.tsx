"use client";

import Link from "next/link";
import { ArrowRight, Copy, ExternalLink, FileDown, IndianRupee } from "lucide-react";
import { useState } from "react";
import { Avatar, ListHead, RowMenu, Sheet, type MenuItem } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { rupees } from "@/modules/crm/shared";
import { ContactButtons, RowFlag, SheetContact } from "./list-bits";

export type MoneyHistory = {
  id: string; date: string; kind: string; mode: string; amount: number; refund: boolean; voided: boolean; receipt: string | null; txn: string | null;
};
export type CustomerMoneyRow = {
  id: string; href: string; name: string; phone: string | null; reference: string; status: string; statusLabel: string;
  trip: string; tripFull: string; total: number; paid: number; balance: number; priceSet: boolean; tripDone: boolean; test: boolean;
  lastPaid: string | null; history: MoneyHistory[];
};

/** Customer, trip, total, paid, balance, actions. */
const COLS = "grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,0.9fr)_6.5rem]";

const reminder = (r: CustomerMoneyRow) => r.balance > 0.5
  ? `Hi ${r.name}, a reminder for your booking ${r.reference} on ${r.tripFull}: ${rupees(r.balance)} is still due. Thank you.`
  : `Hi ${r.name}, about your booking ${r.reference}: `;

function Progress({ r }: { r: CustomerMoneyRow }) {
  const pct = r.total > 0 ? Math.min(100, Math.max(0, Math.round((r.paid / r.total) * 100))) : r.paid > 0 ? 100 : 0;
  return (
    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${pct}% paid`}>
      <span className={cn("block h-full rounded-full", pct >= 100 ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
    </span>
  );
}

function Balance({ r }: { r: CustomerMoneyRow }) {
  if (!r.priceSet) return <span className="text-muted">Price not set</span>;
  if (r.balance > 0.5) return <span className="font-semibold text-amber-700 tabular-nums">{rupees(r.balance)}</span>;
  if (r.balance < -0.5) return <span className="text-brand-700 tabular-nums">{rupees(-r.balance)} over</span>;
  return <span className="font-medium text-emerald-700">Paid</span>;
}

/** One row per customer booking; a row opens the payment history with a reminder and Record a payment. */
export function CustomerPaymentsList({ rows }: { rows: CustomerMoneyRow[] }) {
  const [open, setOpen] = useState<CustomerMoneyRow | null>(null);
  const menu = (r: CustomerMoneyRow): MenuItem[] => [
    { label: "Record a payment", href: `${r.href}?tab=money`, icon: <IndianRupee /> },
    { label: "Open booking", href: r.href, icon: <ExternalLink /> },
    { label: "Copy reference", onSelect: () => navigator.clipboard?.writeText(r.reference).catch(() => {}), icon: <Copy /> },
  ];
  const Status = ({ r }: { r: CustomerMoneyRow }) => (
    <span className="flex flex-wrap items-center gap-1.5"><Badge tone={statusTone(r.status)}>{r.statusLabel}</Badge>{r.test && <Badge tone="slate">Test</Badge>}</span>
  );

  return (
    <>
      {/* Phones: one card per customer booking. */}
      <ul className="divide-y divide-line/70 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface/60">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <span className="shrink-0 text-sm"><Balance r={r} /></span>
                </div>
                <span className="block font-mono text-xs text-muted">{r.reference}</span>
                <p className="mt-1.5 text-xs text-muted">Trip {r.trip}</p>
                <div className="mt-1.5"><Status r={r} /></div>
                {r.tripDone && r.balance > 0.5 && <RowFlag tone="amber">Trip done: collect the balance</RowFlag>}
                <div className="mt-2.5 flex items-end justify-between gap-3">
                  <div className="min-w-0 flex-1 text-xs text-muted">
                    <span className="tabular-nums">{rupees(r.paid)} of {r.priceSet ? rupees(r.total) : "?"} paid</span>
                    <Progress r={r} />
                  </div>
                  <ContactButtons name={r.name} phone={r.phone} message={reminder(r)} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[900px]">
          <ListHead cols={COLS}>
            <span>Customer</span><span>Trip</span><span className="text-right">Total</span><span>Paid</span><span className="text-right">Balance</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line/60 px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface/50`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block font-mono text-xs text-muted">{r.reference}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-ink/85" title={r.tripFull}>{r.trip}</span>
                  <span className="mt-0.5 block"><Status r={r} /></span>
                </div>
                <div className="text-right text-ink/85 tabular-nums">{r.priceSet ? rupees(r.total) : <span className="text-muted">Not set</span>}</div>
                <div className="min-w-0">
                  <span className="block text-ink/85 tabular-nums">{rupees(r.paid)}</span>
                  <Progress r={r} />
                </div>
                <div className="text-right">
                  <Balance r={r} />
                  {r.tripDone && r.balance > 0.5 && <RowFlag tone="amber">Trip done</RowFlag>}
                </div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={reminder(r)} />
                  <RowMenu items={menu(r)} label={`More for ${r.reference}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{open.reference}</span><Status r={open} /></span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={`${open.href}?tab=money`}>Record a payment <ArrowRight aria-hidden /></Link></Button>
            <Button asChild variant="outline"><Link href={open.href}>Open booking</Link></Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 grid grid-cols-3 divide-x divide-line/70 rounded-xl border border-line/80 text-center">
              <div className="px-2 py-3"><p className="text-xs text-muted">Total</p><p className="mt-0.5 font-semibold tabular-nums">{open.priceSet ? rupees(open.total) : "Not set"}</p></div>
              <div className="px-2 py-3"><p className="text-xs text-muted">Paid</p><p className="mt-0.5 font-semibold text-emerald-700 tabular-nums">{rupees(open.paid)}</p></div>
              <div className="px-2 py-3"><p className="text-xs text-muted">Balance</p><p className="mt-0.5 font-semibold"><Balance r={open} /></p></div>
            </div>
            {open.phone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.phone} message={reminder(open)} /></div>}
            {open.tripDone && open.balance > 0.5 && (
              <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">The trip is done. Collect the balance and issue the final invoice.</p>
            )}
            <section>
              <h3 className="mb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">Payment history</h3>
              {open.history.length ? (
                <ul className="divide-y divide-line/70 rounded-xl border border-line/80">
                  {open.history.map((p) => (
                    <li key={p.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{p.kind}{p.voided && <Badge tone="red" className="ml-2">Voided</Badge>}</p>
                        <p className="text-xs text-muted">{p.date} · {p.mode}{p.txn ? ` · ${p.txn}` : ""}</p>
                        {p.receipt && !p.voided && (
                          <a href={`/api/admin/documents/receipt/${p.id}`} target="_blank" rel="noopener" className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
                            <FileDown className="size-3.5" aria-hidden /> Receipt {p.receipt}
                          </a>
                        )}
                      </div>
                      <span className={cn("shrink-0 font-semibold tabular-nums", p.voided ? "text-muted line-through" : p.refund ? "text-red-600" : "text-ink")}>
                        {p.refund ? "− " : ""}{rupees(p.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-xl border border-dashed border-line px-3.5 py-4 text-center text-sm text-muted">No payments yet.</p>}
            </section>
          </>
        )}
      </Sheet>
    </>
  );
}
