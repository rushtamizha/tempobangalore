"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, ExternalLink, ListFilter, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ListDeleteDialog, type DeleteTarget } from "@/components/admin/list-delete";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "../date-fields";
import { Alert, Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { deleteRecord } from "@/modules/admin/actions";
import { deleteDriverPaymentAction, recordDriverPaymentAction } from "@/modules/crm/actions/drivers";
import { DELETE_TEXT, PAYMENT_MODES, rupees, todayIST } from "@/modules/crm/shared";
import { FormRow } from "../ui";
import { ContactButtons, SheetContact } from "./list-bits";
import { useCrmForm } from "./use-crm-form";

export type DriverOption = { id: string; name: string; trips: { id: string; label: string }[] };
export type DriverRow = {
  id: string; name: string; phone: string | null; active: boolean; license: string | null;
  tripsInPeriod: number; tripsTotal: number; paidInPeriod: number; paidTotal: number; lastPaid: string | null;
  paymentsHref: string; driverHref: string;
};
export type DriverPaymentRow = {
  id: string; driver: string; driverPhone: string | null; paymentsHref: string | null; driverHref: string | null;
  date: string; dateFull: string; booking: string | null; bookingHref: string | null; guest: string | null;
  mode: string; txn: string | null; notes: string | null; amount: number; voided: boolean; voidReason: string | null;
};

const greet = (name: string) => `Hi ${name}, `;
const NO_TRIP = "none";

/* ---------- Record a payment ---------- */

/** The payment form in a sheet. Mount it to open it, so every opening starts clean. */
export function DriverPaymentSheet({ drivers, driverId = "", onClose }: { drivers: DriverOption[]; driverId?: string; onClose: () => void }) {
  const blank = { driverId, bookingId: NO_TRIP, amount: "", paidOn: todayIST(), mode: "upi", reference: "", notes: "" };
  const f = useCrmForm(blank, "dpf", false);
  const [done, setDone] = useState<string | null>(null);
  const driver = drivers.find((d) => d.id === f.v.driverId);
  const save = () => f.save(
    () => recordDriverPaymentAction({ ...f.v, driverId: f.v.driverId || "missing", bookingId: f.v.bookingId === NO_TRIP ? null : f.v.bookingId, amount: Number(f.v.amount || 0) }),
    "Payment recorded",
    () => {
      setDone(`Payment of ${rupees(Number(f.v.amount))} to ${driver?.name ?? "the driver"} recorded.`);
      f.reset({ ...blank, driverId: f.v.driverId });
      f.router.refresh();
    },
  );
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title="Record a payment to a driver" subtitle="A payment for a trip counts in that trip's profit."
      footer={done ? (
        <>
          <Button className="flex-1" onClick={onClose}>Done</Button>
          <Button variant="outline" onClick={() => { setDone(null); f.setMsg(null); }}>Record another</Button>
        </>
      ) : (
        <>
          <Button className="flex-1" loading={f.pending} onClick={save}>Record payment</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </>
      )}>
      {done ? <Alert tone="success">{done}</Alert> : (
        <div className="grid grid-cols-1 gap-4">
          <FormRow label="Driver" htmlFor="dpf-driverId" required error={f.errors.driverId}>
            <Select id="dpf-driverId" value={f.v.driverId || undefined} placeholder="Choose the driver" onValueChange={(x) => f.set({ driverId: x, bookingId: NO_TRIP })}
              options={drivers.map((d) => ({ value: d.id, label: d.name }))} />
          </FormRow>
          <FormRow label="For a trip" htmlFor="dpf-bookingId" error={f.errors.bookingId} help={driver && !driver.trips.length ? "This driver has no trips yet." : undefined}>
            <Select id="dpf-bookingId" value={f.v.bookingId} disabled={!driver} onValueChange={(x) => f.set({ bookingId: x })}
              options={[{ value: NO_TRIP, label: "Not for one trip (salary, advance)" }, ...(driver?.trips ?? []).map((t) => ({ value: t.id, label: t.label }))]} />
          </FormRow>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormRow label="Amount (₹)" htmlFor="dpf-amount" required error={f.errors.amount}>
              <Input id="dpf-amount" type="number" min={0} step="any" inputMode="decimal" value={f.v.amount} onChange={(e) => f.set({ amount: e.target.value })} />
            </FormRow>
            <FormRow label="Date" htmlFor="dpf-paidOn" error={f.errors.paidOn}>
              <DateField id="dpf-paidOn" value={f.v.paidOn} max={todayIST()} onChange={(paidOn) => f.set({ paidOn })} />
            </FormRow>
          </div>
          <FormRow label="Paid by" htmlFor="dpf-mode">
            <Select id="dpf-mode" value={f.v.mode} onValueChange={(m) => f.set({ mode: m })} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} />
          </FormRow>
          <FormRow label="Reference" htmlFor="dpf-reference" help="UTR or receipt number, if any.">
            <Input id="dpf-reference" value={f.v.reference} maxLength={120} onChange={(e) => f.set({ reference: e.target.value })} />
          </FormRow>
          <FormRow label="Note" htmlFor="dpf-notes"><Input id="dpf-notes" value={f.v.notes} maxLength={500} placeholder="Bata for 2 days" onChange={(e) => f.set({ notes: e.target.value })} /></FormRow>
          {f.msg && !f.msg.ok && <Alert tone="error">{f.msg.text}</Alert>}
        </div>
      )}
    </Sheet>
  );
}

/** The page's "Record payment" button and the sheet it opens. */
export function RecordDriverPayment({ drivers }: { drivers: DriverOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" className="h-10" disabled={!drivers.length} onClick={() => setOpen(true)}><Plus aria-hidden /> Record payment</Button>
      {open && <DriverPaymentSheet drivers={drivers} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ---------- Drivers ---------- */

/** Driver, trips this period, paid this period, paid in all, actions. */
const DRIVER_COLS = "grid-cols-[minmax(0,1.6fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_6.5rem]";

/** Drivers are deleted like any other driver record (admin/actions), which takes the payments made to them too. */
const deleteDriver = (id: string) => deleteRecord("drivers", id);

export function DriversList({ rows, drivers, period }: { rows: DriverRow[]; drivers: DriverOption[]; period: string }) {
  const [open, setOpen] = useState<DriverRow | null>(null);
  const [record, setRecord] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const canPay = (r: DriverRow) => drivers.some((d) => d.id === r.id);
  const remove = (r: DriverRow) => { setOpen(null); setDeleting({ id: r.id, name: r.name, description: DELETE_TEXT.driver }); };
  const menu = (r: DriverRow): MenuItem[] => [
    ...(canPay(r) ? [{ label: "Record payment", onSelect: () => setRecord(r.id), icon: <Plus /> }] : []),
    { label: "Show payments", href: r.paymentsHref, icon: <ListFilter /> },
    { label: "Open driver", href: r.driverHref, icon: <ExternalLink /> },
    { label: "Delete driver", tone: "danger", onSelect: () => remove(r), icon: <Trash2 /> },
  ];
  return (
    <>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{rupees(r.paidInPeriod)}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted">{r.tripsInPeriod} {r.tripsInPeriod === 1 ? "trip" : "trips"} this period · {rupees(r.paidTotal)} paid in all</p>
                {!r.active && <Badge tone="slate" className="mt-1.5">Inactive</Badge>}
                <div className="mt-2.5 flex justify-end"><ContactButtons name={r.name} phone={r.phone} message={greet(r.name)} /></div>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[760px]">
          <ListHead cols={DRIVER_COLS}>
            <span>Driver</span><span className="text-right">Trips</span><span className="text-right">Paid, this period</span><span className="text-right">Paid in all</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${DRIVER_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="flex items-center gap-1.5 text-xs text-muted tabular-nums">{r.phone ?? "No mobile"}{!r.active && <Badge tone="slate">Inactive</Badge>}</span>
                  </div>
                </div>
                <div className="text-right text-ink/85 tabular-nums">{r.tripsInPeriod}</div>
                <div className="text-right font-medium tabular-nums">{rupees(r.paidInPeriod)}</div>
                <div className="text-right text-ink/85 tabular-nums">{rupees(r.paidTotal)}</div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={greet(r.name)} />
                  <RowMenu items={menu(r)} label={`More for ${r.name}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open ? () => remove(open) : undefined} deleteLabel="Delete this driver" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="tabular-nums">{open.phone ?? "No mobile"}</span>{!open.active && <Badge tone="slate">Inactive</Badge>}</span> : undefined}
        footer={open ? (
          <>
            {canPay(open)
              ? <Button className="flex-1" onClick={() => { const id = open.id; setOpen(null); setRecord(id); }}><Plus aria-hidden /> Record payment</Button>
              : <Button asChild className="flex-1"><Link href={open.driverHref}>Open driver <ArrowRight aria-hidden /></Link></Button>}
            <Button asChild variant="outline"><Link href={open.paymentsHref}>Show payments</Link></Button>
          </>
        ) : undefined}>
        {open && (
          <>
            {open.phone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.phone} message={greet(open.name)} /></div>}
            <SheetSection title={period} rows={[
              { label: "Trips", value: <span className="tabular-nums">{open.tripsInPeriod}</span> },
              { label: "Paid", value: <span className="tabular-nums">{rupees(open.paidInPeriod)}</span> },
            ]} />
            <SheetSection title="In all" rows={[
              { label: "Trips", value: <span className="tabular-nums">{open.tripsTotal}</span> },
              { label: "Paid", value: <span className="tabular-nums">{rupees(open.paidTotal)}</span> },
              { label: "Last paid", value: open.lastPaid ?? "Not paid yet" },
              { label: "Licence", value: open.license },
              { label: "Driver record", value: <Link href={open.driverHref} className="font-medium text-brand-700 hover:underline">Open driver</Link> },
            ]} />
          </>
        )}
      </Sheet>

      {record !== null && <DriverPaymentSheet drivers={drivers} driverId={record} onClose={() => setRecord(null)} />}
      <ListDeleteDialog target={deleting} noun="driver" check="drivers" action={deleteDriver} onClose={() => setDeleting(null)} />
    </>
  );
}

/* ---------- Payments ---------- */

/** Driver, date, for, paid by, amount, menu. */
const PAY_COLS = "grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_2.5rem]";

function Paid({ r, className }: { r: DriverPaymentRow; className?: string }) {
  return <span className={cn("tabular-nums", r.voided ? "text-muted line-through" : "text-ink", className)}>{rupees(r.amount)}</span>;
}

export function DriverPaymentsList({ rows }: { rows: DriverPaymentRow[] }) {
  const [open, setOpen] = useState<DriverPaymentRow | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const close = () => setOpen(null);
  const forTrip = (r: DriverPaymentRow) => (r.booking ? <><span className="font-mono">{r.booking}</span>{r.guest ? ` · ${r.guest}` : ""}</> : "Not for one trip");
  const remove = (r: DriverPaymentRow) => {
    setOpen(null);
    setDeleting({
      id: r.id, name: "this payment",
      description: `${rupees(r.amount)} paid to ${r.driver} on ${r.dateFull}. ${r.voided ? "It was voided earlier, and deleting takes it off the list." : `It comes off what ${r.driver} has been paid.`}`,
    });
  };
  const menu = (r: DriverPaymentRow): MenuItem[] => [
    ...(r.bookingHref ? [{ label: "Open booking", href: r.bookingHref, icon: <CalendarCheck /> }] : []),
    ...(r.paymentsHref ? [{ label: `All payments to ${r.driver}`, href: r.paymentsHref, icon: <ListFilter /> }] : []),
    ...(r.driverHref ? [{ label: "Open driver", href: r.driverHref, icon: <ExternalLink /> }] : []),
    { label: "Delete payment", tone: "danger", onSelect: () => remove(r), icon: <Trash2 /> },
  ];

  return (
    <>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.driver} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.driver}</button>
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
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[820px]">
          <ListHead cols={PAY_COLS}>
            <span>Driver</span><span>Date</span><span>For</span><span>Paid by</span><span className="text-right">Amount</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${PAY_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.driver} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.driver}</button>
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
                  <RowMenu items={menu(r)} label={`More for this payment to ${r.driver}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open ? () => remove(open) : undefined} deleteLabel="Delete this payment" onOpenChange={(o) => { if (!o) close(); }}
        title={open?.driver ?? ""} header={open ? <Avatar name={open.driver} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span>Paid {open.dateFull}</span>{open.voided && <Badge tone="red">Voided</Badge>}</span> : undefined}
        footer={open ? (
          <>
            {open.bookingHref
              ? <Button asChild className="flex-1"><Link href={open.bookingHref}>Open booking <ArrowRight aria-hidden /></Link></Button>
              : open.paymentsHref ? <Button asChild className="flex-1"><Link href={open.paymentsHref}>All payments to this driver <ArrowRight aria-hidden /></Link></Button> : null}
            <Button variant="outline" onClick={close}>Close</Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">Paid to the driver</p>
              <p className="mt-0.5 text-2xl font-semibold"><Paid r={open} /></p>
              <p className="mt-0.5 text-xs text-muted">{open.mode} · {open.dateFull}</p>
            </div>
            {open.driverPhone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.driverPhone} message={greet(open.driver)} /></div>}
            {open.voided && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">This payment was voided{open.voidReason ? `: ${open.voidReason}` : "."} It doesn&apos;t count anywhere.</p>}
            <SheetSection title="Payment" rows={[
              { label: "Date", value: open.dateFull },
              { label: "Paid by", value: open.mode },
              { label: "Reference", value: open.txn ? <span className="font-mono">{open.txn}</span> : null },
              { label: "Note", value: open.notes },
              { label: "For", value: forTrip(open) },
            ]} />
          </>
        )}
      </Sheet>
      <ListDeleteDialog target={deleting} noun="payment" action={deleteDriverPaymentAction} onClose={() => setDeleting(null)} />
    </>
  );
}
