"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, ExternalLink, ListFilter, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ListDeleteDialog, type DeleteTarget } from "@/components/admin/list-delete";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { deleteVendorPaymentAction } from "@/modules/crm/actions/money";
import { deleteVendorAction } from "@/modules/crm/actions/vendors";
import { DELETE_TEXT, rupees } from "@/modules/crm/shared";
import { ContactButtons, SheetContact } from "./list-bits";
import { VendorPaymentSheet, type VendorOption } from "./vendor-payment-form";

export type VendorBalanceRow = {
  id: string; name: string; phone: string | null; active: boolean; trips: number; owed: number; paid: number; balance: number;
  paymentsHref: string; vendorHref: string;
};

export type VendorPaymentRow = {
  id: string; vendor: string; vendorPhone: string | null; paymentsHref: string | null; vendorHref: string | null;
  date: string; dateFull: string; booking: string | null; bookingHref: string | null; guest: string | null;
  mode: string; txn: string | null; notes: string | null; amount: number; voided: boolean; voidReason: string | null;
};

const greet = (name: string) => `Hi ${name}, `;

/** "₹4,000" due in amber, "Settled", or "₹2,000 paid ahead" when the vendor has been paid more than the trips so far. */
function Balance({ value, className }: { value: number; className?: string }) {
  if (value > 0.5) return <span className={cn("font-semibold text-amber-700 tabular-nums", className)}>{rupees(value)}</span>;
  if (value < -0.5) return <span className={cn("text-brand-700 tabular-nums", className)}>{rupees(-value)} paid ahead</span>;
  return <span className={cn("text-emerald-700", className)}>Settled</span>;
}

/* ---------- What each vendor is owed ---------- */

/** Vendor, trips, owed for trips, paid, balance, actions. */
const BAL_COLS = "grid-cols-[minmax(0,1.6fr)_minmax(0,0.5fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1fr)_6.5rem]";

/** One row per vendor with the running balance; a row opens a quick view with Record payment. */
export function VendorBalancesList({ rows, vendors }: { rows: VendorBalanceRow[]; vendors: VendorOption[] }) {
  const [open, setOpen] = useState<VendorBalanceRow | null>(null);
  const [record, setRecord] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const canRecord = (r: VendorBalanceRow) => vendors.some((v) => v.id === r.id);
  const remove = (r: VendorBalanceRow) => { setOpen(null); setDeleting({ id: r.id, name: r.name, description: DELETE_TEXT.vendor }); };
  const menu = (r: VendorBalanceRow): MenuItem[] => [
    ...(canRecord(r) ? [{ label: "Record payment", onSelect: () => setRecord(r.id), icon: <Plus /> }] : []),
    { label: "Show payments", href: r.paymentsHref, icon: <ListFilter /> },
    { label: "Open vendor", href: r.vendorHref, icon: <ExternalLink /> },
    { label: "Delete vendor", tone: "danger", onSelect: () => remove(r), icon: <Trash2 /> },
  ];

  return (
    <>
      {/* Phones: one card per vendor; tapping it opens the quick view. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <Balance value={r.balance} className="shrink-0 text-sm" />
                </div>
                <p className="mt-1 truncate text-xs text-muted">{r.trips} {r.trips === 1 ? "trip" : "trips"} · owed {rupees(r.owed)} · paid {rupees(r.paid)}</p>
                {!r.active && <Badge tone="slate" className="mt-1.5">Inactive</Badge>}
                <div className="mt-2.5 flex justify-end"><ContactButtons name={r.name} phone={r.phone} message={greet(r.name)} /></div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header; a row opens the quick view. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[820px]">
          <ListHead cols={BAL_COLS}>
            <span>Vendor</span><span className="text-right">Trips</span><span className="text-right">Owed for trips</span><span className="text-right">Paid</span><span className="text-right">Balance</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${BAL_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="flex items-center gap-1.5 text-xs text-muted tabular-nums">{r.phone ?? "No mobile"}{!r.active && <Badge tone="slate">Inactive</Badge>}</span>
                  </div>
                </div>
                <div className="text-right text-ink/85 tabular-nums">{r.trips}</div>
                <div className="text-right text-ink/85 tabular-nums">{rupees(r.owed)}</div>
                <div className="text-right text-ink/85 tabular-nums">{rupees(r.paid)}</div>
                <div className="text-right"><Balance value={r.balance} /></div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={greet(r.name)} />
                  <RowMenu items={menu(r)} label={`More for ${r.name}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open ? () => remove(open) : undefined} deleteLabel="Delete this vendor" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="tabular-nums">{open.phone ?? "No mobile"}</span>{!open.active && <Badge tone="slate">Inactive</Badge>}</span> : undefined}
        footer={open ? (
          <>
            {canRecord(open)
              ? <Button className="flex-1" onClick={() => { const id = open.id; setOpen(null); setRecord(id); }}><Plus aria-hidden /> Record payment</Button>
              : <Button asChild className="flex-1"><Link href={open.vendorHref}>Open vendor <ArrowRight aria-hidden /></Link></Button>}
            <Button asChild variant="outline"><Link href={open.paymentsHref}>Show payments</Link></Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">Balance</p>
              <p className="mt-0.5 text-2xl"><Balance value={open.balance} /></p>
              <p className="mt-0.5 text-xs text-muted">
                {open.balance > 0.5 ? "Due for the trips so far." : open.balance < -0.5 ? "You have paid more than the trips so far." : "Nothing due for the trips so far."}
              </p>
            </div>
            {open.phone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.phone} message={greet(open.name)} /></div>}
            <SheetSection title="Account" rows={[
              { label: "Trips", value: <span className="tabular-nums">{open.trips}</span> },
              { label: "Owed for trips", value: <span className="tabular-nums">{rupees(open.owed)}</span> },
              { label: "Paid", value: <span className="tabular-nums">{rupees(open.paid)}</span> },
              { label: "Vendor record", value: <Link href={open.vendorHref} className="font-medium text-brand-700 hover:underline">Open vendor</Link> },
            ]} />
          </>
        )}
      </Sheet>

      {record !== null && <VendorPaymentSheet vendors={vendors} vendorId={record} onClose={() => setRecord(null)} />}
      <ListDeleteDialog target={deleting} noun="vendor" check="vendors" action={deleteVendorAction} onClose={() => setDeleting(null)} />
    </>
  );
}

/* ---------- Payments in the period ---------- */

/** Vendor, date, for, paid by, amount, menu. */
const PAY_COLS = "grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_2.5rem]";

function Paid({ r, className }: { r: VendorPaymentRow; className?: string }) {
  return <span className={cn("tabular-nums", r.voided ? "text-muted line-through" : "text-ink", className)}>{rupees(r.amount)}</span>;
}

/** Payments made to vendors; a row opens a quick view with the trip it paid for. */
export function VendorPaymentsList({ rows }: { rows: VendorPaymentRow[] }) {
  const [open, setOpen] = useState<VendorPaymentRow | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const remove = (r: VendorPaymentRow) => {
    setOpen(null);
    setDeleting({
      id: r.id, name: "this payment",
      description: `${rupees(r.amount)} paid to ${r.vendor} on ${r.dateFull}. ${r.voided ? "It was voided earlier, and deleting takes it off the list." : "It comes off what the vendor has been paid."}`,
    });
  };
  const menu = (r: VendorPaymentRow): MenuItem[] => [
    ...(r.bookingHref ? [{ label: "Open booking", href: r.bookingHref, icon: <CalendarCheck /> }] : []),
    ...(r.paymentsHref ? [{ label: `All payments to ${r.vendor}`, href: r.paymentsHref, icon: <ListFilter /> }] : []),
    ...(r.vendorHref ? [{ label: "Open vendor", href: r.vendorHref, icon: <ExternalLink /> }] : []),
    { label: "Delete payment", tone: "danger", onSelect: () => remove(r), icon: <Trash2 /> },
  ];
  const forTrip = (r: VendorPaymentRow) => r.booking ? <><span className="font-mono">{r.booking}</span>{r.guest ? ` · ${r.guest}` : ""}</> : "Not for one trip";

  return (
    <>
      {/* Phones: one card per payment; tapping it opens the quick view. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.vendor} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.vendor}</button>
                  <Paid r={r} className="shrink-0 text-sm font-semibold" />
                </div>
                <p className="mt-1 truncate text-xs text-muted">{forTrip(r)}</p>
                <p className="truncate text-xs text-muted">{r.mode} · {r.date}</p>
                {r.voided && <Badge tone="red" className="mt-1.5">Voided</Badge>}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header; a row opens the quick view. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[820px]">
          <ListHead cols={PAY_COLS}>
            <span>Vendor</span><span>Date</span><span>For</span><span>Paid by</span><span className="text-right">Amount</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${PAY_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.vendor} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.vendor}</button>
                    {r.voided && <Badge tone="red" className="mt-0.5">Voided</Badge>}
                  </div>
                </div>
                <div className="text-ink/85" title={r.dateFull}>{r.date}</div>
                <div className={cn("min-w-0 truncate", r.booking ? "text-ink/85" : "text-muted")}>{forTrip(r)}</div>
                <div className="min-w-0">
                  <span className="block truncate text-ink/85">{r.mode}</span>
                  {r.txn && <span className="block truncate font-mono text-xs text-muted" title={r.txn}>{r.txn}</span>}
                </div>
                <div className="text-right font-medium"><Paid r={r} /></div>
                <div className="relative z-10 flex justify-end">
                  {menu(r).length > 0 && <RowMenu items={menu(r)} label={`More for this payment to ${r.vendor}`} />}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open ? () => remove(open) : undefined} deleteLabel="Delete this payment" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.vendor ?? ""} header={open ? <Avatar name={open.vendor} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span>Paid {open.dateFull}</span>{open.voided && <Badge tone="red">Voided</Badge>}</span> : undefined}
        footer={open ? (
          <>
            {open.bookingHref
              ? <Button asChild className="flex-1"><Link href={open.bookingHref}>Open booking <ArrowRight aria-hidden /></Link></Button>
              : open.paymentsHref
                ? <Button asChild className="flex-1"><Link href={open.paymentsHref}>All payments to this vendor <ArrowRight aria-hidden /></Link></Button>
                : null}
            <Button variant="outline" className={open.bookingHref || open.paymentsHref ? undefined : "flex-1"} onClick={() => setOpen(null)}>Close</Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">Paid to the vendor</p>
              <p className="mt-0.5 text-2xl font-semibold"><Paid r={open} /></p>
              <p className="mt-0.5 text-xs text-muted">{open.mode} · {open.dateFull}</p>
            </div>
            {open.vendorPhone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.vendorPhone} message={greet(open.vendor)} /></div>}
            {open.voided && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">This payment was voided{open.voidReason ? `: ${open.voidReason}` : "."} It doesn&apos;t count towards the balance.</p>}
            <SheetSection title="Payment" rows={[
              { label: "Date", value: open.dateFull },
              { label: "Paid by", value: open.mode },
              { label: "Reference", value: open.txn ? <span className="font-mono">{open.txn}</span> : null },
              { label: "Note", value: open.notes },
            ]} />
            <SheetSection title="Trip" rows={[
              { label: "For", value: forTrip(open) },
            ]} />
          </>
        )}
      </Sheet>
      <ListDeleteDialog target={deleting} noun="payment" action={deleteVendorPaymentAction} onClose={() => setDeleting(null)} />
    </>
  );
}
