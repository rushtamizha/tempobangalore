"use client";

import { useConfirm } from "@/components/admin/confirm";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Alert, Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { addChargeAction, deleteChargeAction } from "@/modules/crm/actions/bookings";
import { PURPOSE_LABEL, type InvoicePurpose } from "@/modules/crm/documents/model";
import type { InvoiceOptions } from "@/modules/crm/server/invoicing";
import { deletePaymentAction, deleteVendorPaymentAction, markSettledAction, recordPaymentAction, recordVendorPaymentAction } from "@/modules/crm/actions/money";
import type { Result } from "@/modules/crm/server/common";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  CHARGE_KINDS, CHARGE_KIND_LABEL, COST_TO, DOC_KIND_LABEL, PAYMENT_KINDS, PAYMENT_KIND_LABEL, PAYMENT_MODES, PAYMENT_MODE_LABEL, rupees, todayIST,
} from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { FormRow, Panel } from "../ui";
import { DateField } from "../date-fields";
import { InvoiceChooser } from "./invoice-chooser";
import { ShareMenu } from "./share-menu";
import { useCrmAction, useCrmForm, type Msg } from "./use-crm-form";

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come straight from Supabase */

function Note({ msg }: { msg: Msg }) {
  return msg ? <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert> : null;
}

type MoneyRow = [label: string, amount: number, tone?: string];

function MoneyGroup({ title, rows }: { title: string; rows: MoneyRow[] }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold text-muted ">{title}</p>
      <dl className="space-y-1.5 text-sm">
        {rows.map(([k, v, tone], i) => (
          <div key={k} className={cn("flex justify-between gap-3", i === rows.length - 1 && rows.length > 1 && "border-t border-dashed border-line pt-1.5")}>
            <dt className={i === rows.length - 1 && rows.length > 1 ? "font-medium text-ink" : "text-muted"}>{k}</dt>
            <dd className={cn("tabular-nums", i === rows.length - 1 && rows.length > 1 ? "font-semibold" : "font-medium", tone)}>{rupees(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Customer side, vendor side (owner and accounts) and the result (owner and accounts), each with its own total line. */
export function MoneyPanel({ bookingId, money, status, settledAt, canFinance, priceSet = true }: {
  bookingId: string; status: string; settledAt: string | null; canFinance: boolean; priceSet?: boolean;
  money: { expectedTotal: number; billed: number; received: number; refunded: number; balanceDue: number; vendorPayable?: number; vendorPaid?: number; vendorBalance?: number; revenue?: number; companyCost?: number; profit?: number };
}) {
  const { run, msg, pending } = useCrmAction();
  const groups: { title: string; rows: MoneyRow[] }[] = [{
    title: "Customer",
    rows: [
      ["Customer pays", money.expectedTotal],
      ["Received", money.received - money.refunded],
      ["Still to collect", money.balanceDue, money.balanceDue > 0.5 ? "text-amber-700" : "text-emerald-700"],
    ],
  }];
  if (money.vendorPayable !== undefined && money.vendorPayable > 0) {
    groups.push({ title: "Vendor", rows: [["Owed to vendor", money.vendorPayable], ["Paid to vendor", money.vendorPaid ?? 0], ["Still to pay", money.vendorBalance ?? 0, (money.vendorBalance ?? 0) > 0.5 ? "text-amber-700" : "text-emerald-700"]] });
  }
  if (money.profit !== undefined && (money.revenue ?? 0) > 0) {
    groups.push({ title: "Result", rows: [["Revenue before GST", money.revenue ?? 0], ["Vendor and own costs", (money.vendorPayable ?? 0) + (money.companyCost ?? 0)], ["Profit", money.profit, money.profit < 0 ? "text-red-600" : "text-emerald-700"]] });
  }
  return (
    <Panel title="Money" description={money.billed ? `Invoiced ${rupees(money.billed)}` : "No invoice issued yet."}>
      {!priceSet && (
        <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">No price yet. Enter the agreed price under Details.</p>
      )}
      <div className="space-y-4">
        {groups.map((g) => <MoneyGroup key={g.title} title={g.title} rows={g.rows} />)}
      </div>
      {money.profit !== undefined && (money.revenue ?? 0) === 0 && (
        <p className="mt-4 text-xs text-muted">Profit shows here once the invoice is issued.</p>
      )}
      {canFinance && (status === "completed" || status === "cancelled") && (
        <div className="mt-4 border-t border-line pt-3">
          {settledAt ? <Badge tone="green">Settled</Badge> : <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => markSettledAction(bookingId), "Booking settled")}>Mark settled</Button>}
        </div>
      )}
      <div className="mt-2"><Note msg={msg} /></div>
    </Panel>
  );
}

export function ChargesPanel({ bookingId, charges, canVendors, closed }: { bookingId: string; charges: any[]; canVendors: boolean; closed: boolean }) {
  const blank = { kind: "toll", description: "", qty: "1", rate: "", billCustomer: true, costTo: "none" };
  const f = useCrmForm(blank, "ch", false);
  const { run, msg, pending } = useCrmAction();
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const add = () => f.save(() => addChargeAction({ bookingId, ...f.v, qty: Number(f.v.qty || 0), rate: Number(f.v.rate || 0) }), "Charge added", () => { f.reset(blank); setOpen(false); f.router.refresh(); });
  return (
    <Panel title="Extra charges" description="Tolls, parking, extra km and similar. Billed ones go on the invoice."
      action={!closed && !open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add charge</Button> : undefined}>
      {charges.length > 0 ? (
        <ul className="divide-y divide-line text-sm">
          {charges.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-medium">{CHARGE_KIND_LABEL[c.kind]}{c.description ? ` · ${c.description}` : ""}</p>
                <p className="text-xs text-muted">{Number(c.qty)} × {rupees(c.rate)}{c.bill_customer ? " · on invoice" : " · not billed"}{canVendors && c.cost_to !== "none" ? ` · ${c.cost_to === "vendor" ? "owed to vendor" : "our cost"}` : ""}</p>
              </div>
              <span className="font-medium tabular-nums">{rupees(c.amount)}</span>
              <Button size="sm" variant="danger-ghost" loading={pending} onClick={async () => { if (await ask({ title: "Remove this charge?", description: `${CHARGE_KIND_LABEL[c.kind]}${c.description ? ` · ${c.description}` : ""} · ${rupees(c.amount)}`, confirmLabel: "Remove charge", danger: true })) run(() => deleteChargeAction(c.id), "Charge removed"); }}>Remove</Button>
            </li>
          ))}
        </ul>
      ) : !open && <p className="text-sm text-muted">No extra charges.</p>}
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface/30 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormRow label="Charge" htmlFor="ch-kind"><Select id="ch-kind" size="sm" value={f.v.kind} onValueChange={(k) => f.set({ kind: k })} options={CHARGE_KINDS.map((k) => ({ value: k.value, label: k.label }))} /></FormRow>
            <FormRow label="Description" htmlFor="ch-description" error={f.errors.description}><Input id="ch-description" value={f.v.description} maxLength={200} onChange={(e) => f.set({ description: e.target.value })} /></FormRow>
            <FormRow label="Quantity" htmlFor="ch-qty" error={f.errors.qty}><Input id="ch-qty" type="number" min={0} step="any" inputMode="decimal" value={f.v.qty} onChange={(e) => f.set({ qty: e.target.value })} /></FormRow>
            <FormRow label="Rate (₹)" htmlFor="ch-rate" error={f.errors.rate}><Input id="ch-rate" type="number" min={0} step="any" inputMode="decimal" value={f.v.rate} onChange={(e) => f.set({ rate: e.target.value })} /></FormRow>
          </div>
          <Switch checked={f.v.billCustomer} onCheckedChange={(c) => f.set({ billCustomer: c })} label="Bill the customer" description="Adds it to the next invoice. GST is added on top." />
          {canVendors && (
            <FormRow label="Our cost" htmlFor="ch-costTo"><Select id="ch-costTo" size="sm" value={f.v.costTo} onValueChange={(c) => f.set({ costTo: c })} options={COST_TO.map((c) => ({ value: c.value, label: c.label }))} /></FormRow>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={f.pending} onClick={add}>Add charge</Button>
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); f.reset(blank); }}>Close</Button>
          </div>
          <Note msg={f.msg} />
        </div>
      )}
      <Note msg={msg} />
    </Panel>
  );
}

/** Delete a payment entered by mistake, after a confirmation in a pop-up (a sheet on phones). */
function DeletePayment({ what, warning, action }: { what: string; warning?: string; action: () => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const { run, msg, setMsg, pending, router } = useCrmAction();
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMsg(null); }}>
      <DialogTrigger asChild><Button size="sm" variant="danger-ghost">Delete</Button></DialogTrigger>
      <DialogContent side="bottom" title="Delete this payment?" description={what}>
        <div className="space-y-4">
          {warning && <Alert tone="warn">{warning}</Alert>}
          {msg && !msg.ok && <Alert tone="error">{msg.text}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <DialogClose asChild><Button variant="ghost">Keep it</Button></DialogClose>
            <Button variant="danger" loading={pending} onClick={() => run(action, "Payment deleted", () => { setOpen(false); router.refresh(); })}>Delete payment</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentsPanel({ bookingId, payments, canBilling, balanceDue, documents = [] }: { bookingId: string; payments: any[]; canBilling: boolean; balanceDue: number; documents?: any[] }) {
  const blank = { kind: payments.some((p) => !p.voided_at) ? "balance" : "advance", amount: "", paidOn: todayIST(), mode: "upi", reference: "", notes: "" };
  const f = useCrmForm(blank, "pay", false);
  const [open, setOpen] = useState(false);
  const invoiceOf = (docId: string | null) => (docId ? (documents.find((d) => d.id === docId && d.status === "issued")?.number as string | undefined) : undefined);
  const record = () => f.save(() => recordPaymentAction({ bookingId, ...f.v, amount: Number(f.v.amount || 0) }), "Payment recorded. Receipt number issued.", () => { f.reset(blank); setOpen(false); f.router.refresh(); });
  return (
    <Panel title="Customer payments" description={balanceDue > 0.5 ? `${rupees(balanceDue)} still to collect` : "Nothing left to collect."}
      action={canBilling && !open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Record payment</Button> : undefined}>
      {payments.length > 0 ? (
        <ul className="divide-y divide-line text-sm">
          {payments.map((p) => (
            <li key={p.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5", p.voided_at && "opacity-60")}>
              <div className="min-w-0 flex-1 basis-44">
                <p className="font-medium">{PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_MODE_LABEL[p.mode]}{p.voided_at && <Badge tone="red" className="ml-2">Voided</Badge>}</p>
                <p className="text-xs text-muted [overflow-wrap:anywhere]">{p.paid_on} · {p.receipt_number}{p.reference ? ` · ${p.reference}` : ""}{p.voided_at ? ` · ${p.void_reason}` : ""}</p>
              </div>
              <span className={cn("font-medium tabular-nums", p.kind === "refund" && "text-red-600")}>{p.kind === "refund" ? "− " : ""}{rupees(p.amount)}</span>
              {!p.voided_at && <ShareMenu type="receipt" id={p.id} className="basis-full" />}
              {canBilling && (
                <DeletePayment action={() => deletePaymentAction(p.id)}
                  what={`${PAYMENT_KIND_LABEL[p.kind]} of ${rupees(p.amount)} on ${p.paid_on}, receipt ${p.receipt_number}. ${p.voided_at ? "It was voided earlier, and deleting takes it off the list." : `It comes off the money ${p.kind === "refund" ? "refunded" : "received"} and its receipt link stops working.`} This can't be undone.`}
                  warning={invoiceOf(p.document_id) ? `It is on invoice ${invoiceOf(p.document_id)}, which stays as issued. If that invoice is wrong, raise a credit note for it.` : undefined} />
              )}
            </li>
          ))}
        </ul>
      ) : !open && <p className="text-sm text-muted">No payments yet.</p>}
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface/30 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormRow label="Type" htmlFor="pay-kind"><Select id="pay-kind" size="sm" value={f.v.kind} onValueChange={(k) => f.set({ kind: k })} options={PAYMENT_KINDS.map((k) => ({ value: k.value, label: k.label }))} /></FormRow>
            <FormRow label="Amount (₹)" htmlFor="pay-amount" required error={f.errors.amount}><Input id="pay-amount" type="number" min={0} step="any" inputMode="decimal" value={f.v.amount} onChange={(e) => f.set({ amount: e.target.value })} /></FormRow>
            <FormRow label="Date" htmlFor="pay-paidOn" error={f.errors.paidOn}><DateField id="pay-paidOn" value={f.v.paidOn} max={todayIST()} onChange={(paidOn) => f.set({ paidOn })} /></FormRow>
            <FormRow label="Paid by" htmlFor="pay-mode"><Select id="pay-mode" size="sm" value={f.v.mode} onValueChange={(m) => f.set({ mode: m })} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} /></FormRow>
            <FormRow label="Transaction reference" htmlFor="pay-reference" help="UPI or bank reference, cheque number."><Input id="pay-reference" value={f.v.reference} maxLength={120} onChange={(e) => f.set({ reference: e.target.value })} /></FormRow>
            <FormRow label="Note" htmlFor="pay-notes"><Input id="pay-notes" value={f.v.notes} maxLength={500} onChange={(e) => f.set({ notes: e.target.value })} /></FormRow>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={f.pending} onClick={record}>{f.v.kind === "refund" ? "Record refund" : "Record payment"}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); f.reset(blank); }}>Close</Button>
          </div>
          <Note msg={f.msg} />
        </div>
      )}
    </Panel>
  );
}

export function VendorPaymentsPanel({ bookingId, vendorId, vendorName, payments, balance }: { bookingId: string; vendorId: string; vendorName: string; payments: any[]; balance: number }) {
  const blank = { amount: "", paidOn: todayIST(), mode: "upi", reference: "", notes: "" };
  const f = useCrmForm(blank, "vp", false);
  const [open, setOpen] = useState(false);
  return (
    <Panel title={`Payments to ${vendorName}`} description={balance > 0.5 ? `${rupees(balance)} still owed` : "Vendor paid in full."}
      action={!open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Record payment</Button> : undefined}>
      {payments.length > 0 ? (
        <ul className="divide-y divide-line text-sm">
          {payments.map((p) => (
            <li key={p.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 py-2", p.voided_at && "opacity-60")}>
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-medium">{PAYMENT_MODE_LABEL[p.mode]}{p.voided_at && <Badge tone="red" className="ml-2">Voided</Badge>}</p>
                <p className="text-xs text-muted">{p.paid_on}{p.reference ? ` · ${p.reference}` : ""}</p>
              </div>
              <span className="font-medium tabular-nums">{rupees(p.amount)}</span>
              <DeletePayment action={() => deleteVendorPaymentAction(p.id)}
                what={`${rupees(p.amount)} paid to ${vendorName} on ${p.paid_on}. ${p.voided_at ? "It was voided earlier, and deleting takes it off the list." : "It comes off what the vendor has been paid."} This can't be undone.`} />
            </li>
          ))}
        </ul>
      ) : !open && <p className="text-sm text-muted">Nothing paid to the vendor yet.</p>}
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface/30 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormRow label="Amount (₹)" htmlFor="vp-amount" required error={f.errors.amount}><Input id="vp-amount" type="number" min={0} step="any" inputMode="decimal" value={f.v.amount} onChange={(e) => f.set({ amount: e.target.value })} /></FormRow>
            <FormRow label="Date" htmlFor="vp-paidOn"><DateField id="vp-paidOn" value={f.v.paidOn} max={todayIST()} onChange={(paidOn) => f.set({ paidOn })} /></FormRow>
            <FormRow label="Paid by" htmlFor="vp-mode"><Select id="vp-mode" size="sm" value={f.v.mode} onValueChange={(m) => f.set({ mode: m })} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} /></FormRow>
            <FormRow label="Reference" htmlFor="vp-reference"><Input id="vp-reference" value={f.v.reference} maxLength={120} onChange={(e) => f.set({ reference: e.target.value })} /></FormRow>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={f.pending} onClick={() => f.save(() => recordVendorPaymentAction({ vendorId, bookingId, ...f.v, amount: Number(f.v.amount || 0) }), "Vendor payment recorded", () => { f.reset(blank); setOpen(false); f.router.refresh(); })}>Record payment</Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
          </div>
          <Note msg={f.msg} />
        </div>
      )}
    </Panel>
  );
}

const DOC_TONE: Record<string, "slate" | "green" | "red"> = { draft: "slate", issued: "green", cancelled: "red" };

export function DocumentsPanel({ bookingId, documents, status, canBilling, invoiceOptions }: { bookingId: string; documents: any[]; status: string; canBilling: boolean; invoiceOptions?: InvoiceOptions }) {
  const voucherReady = ["confirmed", "assigned", "in_progress", "completed"].includes(status);
  return (
    <Panel title="Documents" description="Drafts can be edited. Issued documents are locked and numbered.">
      <ul className="divide-y divide-line text-sm">
        {documents.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <div className="min-w-0 flex-1 basis-44">
              <Link href={`/admin/invoices/${d.id}`} className="font-medium text-brand-700 hover:underline">{DOC_KIND_LABEL[d.kind]} {d.number ?? ""}</Link>
              {d.kind === "invoice" && <span className="ml-2 text-xs font-medium text-muted">{PURPOSE_LABEL[(d.purpose ?? "final") as InvoicePurpose]}</span>}
              <p className="text-xs text-muted">{d.doc_date} · {rupees(d.total)}{d.cancel_reason ? ` · ${d.cancel_reason}` : ""}</p>
            </div>
            <Badge tone={DOC_TONE[d.status]}>{d.status === "draft" ? "Draft" : d.status === "issued" ? "Issued" : "Cancelled"}</Badge>
            {d.status !== "draft" && <ShareMenu type="document" id={d.id} canSend={d.status === "issued"} className="basis-full" />}
          </li>
        ))}
        <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <div className="min-w-0 flex-1 basis-44">
            <p className="font-medium">Booking voucher</p>
            <p className="text-xs text-muted">{voucherReady ? "Trip, vehicle and driver details for the customer." : "Ready once the booking is confirmed."}</p>
          </div>
          {voucherReady && <ShareMenu type="voucher" id={bookingId} className="basis-full" />}
        </li>
      </ul>
      {canBilling && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {invoiceOptions && <InvoiceChooser options={invoiceOptions} />}
        </div>
      )}
    </Panel>
  );
}
