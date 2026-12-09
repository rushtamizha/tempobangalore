"use client";

import Link from "next/link";
import { ArrowRight, Copy, ExternalLink, FileDown, Phone, Trash2 } from "lucide-react";
import { useState } from "react";
import { ListDeleteDialog, type DeleteTarget } from "@/components/admin/list-delete";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { deletePaymentAction } from "@/modules/crm/actions/money";
import { rupees } from "@/modules/crm/shared";
import { ShareMenu } from "./share-menu";

export type PaymentRow = {
  id: string; bookingHref: string; name: string; phone: string | null; reference: string; receipt: string | null;
  kind: string; kindLabel: string; refund: boolean; mode: string; txn: string | null; notes: string | null;
  amount: number; voided: boolean; voidReason: string | null; date: string; dateFull: string; test: boolean;
};

/** Guest, receipt, type, paid by, amount, menu. */
const COLS = "grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_2.5rem]";

function Amount({ r, className }: { r: PaymentRow; className?: string }) {
  return (
    <span className={cn("tabular-nums", r.voided ? "text-muted line-through" : r.refund ? "text-red-600" : "text-ink", className)}>
      {r.refund ? "− " : ""}{rupees(r.amount)}
    </span>
  );
}

function Flags({ r }: { r: PaymentRow }) {
  if (!r.voided && !r.test) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {r.voided && <Badge tone="red">Voided</Badge>}
      {r.test && <Badge tone="slate">Test</Badge>}
    </span>
  );
}

/** Customer payments as rows; a row opens the receipt on the right, ready to share, with a link to the booking. */
export function PaymentsList({ rows }: { rows: PaymentRow[] }) {
  const [open, setOpen] = useState<PaymentRow | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const shareable = (r: PaymentRow) => !r.voided && Boolean(r.receipt);
  const remove = (r: PaymentRow) => {
    setOpen(null);
    setDeleting({
      id: r.id, name: "this payment",
      description: `${r.kindLabel} of ${rupees(r.amount)} on ${r.dateFull}${r.receipt ? `, receipt ${r.receipt}` : ""}. ${r.voided
        ? "It was voided earlier, and deleting takes it off the list."
        : `It comes off the money ${r.refund ? "refunded" : "received"} and its receipt link stops working.`}`,
    });
  };
  const menu = (r: PaymentRow): MenuItem[] => [
    { label: "Open booking", href: r.bookingHref, icon: <ExternalLink /> },
    ...(shareable(r) ? [{ label: "Open receipt PDF", href: `/api/admin/documents/receipt/${r.id}`, external: true, icon: <FileDown /> }] : []),
    ...(r.receipt ? [{ label: "Copy receipt number", onSelect: () => navigator.clipboard?.writeText(r.receipt!).catch(() => {}), icon: <Copy /> }] : []),
    { label: "Delete payment", tone: "danger", onSelect: () => remove(r), icon: <Trash2 /> },
  ];

  return (
    <>
      {/* Phones: one card per payment; tapping it opens the quick view. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <Amount r={r} className="shrink-0 text-sm font-semibold" />
                </div>
                <span className="block font-mono text-xs text-muted">{r.reference}{r.receipt ? ` · ${r.receipt}` : ""}</span>
                <p className="mt-1.5 truncate text-xs text-muted">{r.kindLabel} · {r.mode} · {r.date}</p>
                <Flags r={r} />
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header; a row opens the quick view. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[860px]">
          <ListHead cols={COLS}>
            <span>Guest</span><span>Receipt</span><span>Type</span><span>Paid by</span><span className="text-right">Amount</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block font-mono text-xs text-muted">{r.reference}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block truncate font-mono text-xs text-ink/85">{r.receipt ?? "No receipt"}</span>
                  <span className="block text-xs text-muted" title={r.dateFull}>{r.date}</span>
                </div>
                <div className="min-w-0"><span className="block truncate text-ink/85">{r.kindLabel}</span><Flags r={r} /></div>
                <div className="min-w-0">
                  <span className="block truncate text-ink/85">{r.mode}</span>
                  {r.txn && <span className="block truncate font-mono text-xs text-muted" title={r.txn}>{r.txn}</span>}
                </div>
                <div className="text-right font-medium"><Amount r={r} /></div>
                <div className="relative z-10 flex justify-end">
                  <RowMenu items={menu(r)} label={`More for ${r.receipt ?? r.reference}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open ? () => remove(open) : undefined} deleteLabel="Delete this payment" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{open.receipt ?? "No receipt number"}</span>{open.voided && <Badge tone="red">Voided</Badge>}{open.test && <Badge tone="slate">Test</Badge>}</span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.bookingHref}>Open booking <ArrowRight aria-hidden /></Link></Button>
            <Button variant="outline" onClick={() => setOpen(null)}>Close</Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">{open.refund ? "Refunded to the customer" : "Received from the customer"}</p>
              <p className="mt-0.5 text-2xl font-semibold"><Amount r={open} /></p>
              <p className="mt-0.5 text-xs text-muted">{open.kindLabel} · {open.mode} · {open.dateFull}</p>
            </div>
            {(open.phone || shareable(open)) && (
              <div className="mb-5 flex flex-wrap items-center gap-1.5">
                {open.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${open.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>}
                {shareable(open) && <ShareMenu type="receipt" id={open.id} className="contents" />}
              </div>
            )}
            {open.voided && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">This payment was voided{open.voidReason ? `: ${open.voidReason}` : "."} It is left out of the totals.</p>}
            <SheetSection title="Payment" rows={[
              { label: "Type", value: open.kindLabel },
              { label: "Date", value: open.dateFull },
              { label: "Paid by", value: open.mode },
              { label: "Transaction reference", value: open.txn ? <span className="font-mono">{open.txn}</span> : null },
              { label: "Note", value: open.notes },
            ]} />
            <SheetSection title="Booking" rows={[
              { label: "Reference", value: <span className="font-mono">{open.reference}</span> },
              { label: "Guest", value: open.name },
              { label: "Mobile", value: open.phone ? <span className="tabular-nums">{open.phone}</span> : null },
            ]} />
          </>
        )}
      </Sheet>
      <ListDeleteDialog target={deleting} noun="payment" check="payments" action={deletePaymentAction} onClose={() => setDeleting(null)} />
    </>
  );
}
