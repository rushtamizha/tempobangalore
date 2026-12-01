"use client";

import Link from "next/link";
import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/misc";
import { createDocumentAction } from "@/modules/crm/actions/documents";
import type { InvoicePurpose } from "@/modules/crm/documents/model";
import type { InvoiceOptions } from "@/modules/crm/server/invoicing";
import { PAYMENT_KIND_LABEL, PAYMENT_MODE_LABEL, rupees } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { useCrmAction } from "./use-crm-form";

const CHOICES: { value: InvoicePurpose; label: string; help: string }[] = [
  { value: "advance", label: "Advance", help: "For the advance the customer paid." },
  { value: "part", label: "Part payment", help: "For a payment towards the balance." },
  { value: "final", label: "Final balance", help: "Closes the booking: the rest of the price and the billed charges." },
];

const shortDate = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function defaultPurpose(o: InvoiceOptions): InvoicePurpose {
  if (o.payments.length === 0 || o.status === "completed") return "final";
  if (o.prior.length === 0 && o.payments.some((p) => p.kind === "advance")) return "advance";
  return "part";
}
const defaultSelection = (o: InvoiceOptions, purpose: InvoicePurpose) =>
  purpose === "final" ? [] : o.payments.filter((p) => (purpose === "advance" ? p.kind === "advance" : p.kind !== "advance")).map((p) => p.id);

/** "Create invoice" for one booking: pick what it covers, then a draft opens for checking and issuing. */
export function InvoiceChooser({ options: o, size = "sm", variant = "outline", label = "Create invoice" }: {
  options: InvoiceOptions; size?: "sm" | "md"; variant?: "outline" | "primary" | "secondary"; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState<InvoicePurpose>(() => defaultPurpose(o));
  const [selected, setSelected] = useState<string[]>(() => defaultSelection(o, defaultPurpose(o)));
  const { run, msg, pending, router } = useCrmAction();

  if (o.draftId) {
    return <Button asChild size={size} variant="secondary"><Link href={`/admin/invoices/${o.draftId}`}>Open draft invoice</Link></Button>;
  }
  if (o.finalIssued) return null;

  const choose = (p: InvoicePurpose) => { setPurpose(p); setSelected(defaultSelection(o, p)); };
  const total = o.payments.filter((p) => selected.includes(p.id)).reduce((s, p) => s + p.amount, 0);
  const disabled = (p: InvoicePurpose) => (p !== "final" && o.payments.length === 0);
  const create = () => run(
    () => createDocumentAction({ bookingId: o.bookingId, kind: "invoice", purpose, paymentIds: purpose === "final" ? undefined : selected }),
    "Draft created",
    (r) => { setOpen(false); router.push(`/admin/invoices/${r.id}`); },
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={size} variant={variant}><FilePlus2 aria-hidden /> {label}</Button>
      </DialogTrigger>
      <DialogContent side="bottom" title="Create an invoice" description={`${o.reference} · ${o.customer}`}>
        <div className="space-y-4">
          <div role="radiogroup" aria-label="What this invoice is for" className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 ring-1 ring-line/80">
            {CHOICES.map((c) => (
              <button key={c.value} type="button" role="radio" aria-checked={purpose === c.value} disabled={disabled(c.value)} onClick={() => choose(c.value)}
                className={cn("min-h-10 rounded-lg px-2 text-sm font-semibold transition disabled:opacity-40",
                  purpose === c.value ? "bg-white text-ink ring-1 ring-line" : "text-muted hover:text-ink")}>
                {c.label}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">{CHOICES.find((c) => c.value === purpose)?.help}</p>

          {purpose !== "final" ? (
            o.payments.length ? (
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-ink/85">Payments not on an invoice yet</p>
                <ul className="divide-y divide-line/70 rounded-xl border border-line/80">
                  {o.payments.map((p) => (
                    <li key={p.id} className="px-3 py-2.5">
                      <Checkbox
                        checked={selected.includes(p.id)}
                        onCheckedChange={(c) => setSelected((s) => (c ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                        label={<span className="flex flex-wrap items-baseline justify-between gap-x-3"><span>{PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_MODE_LABEL[p.mode]} · {shortDate(p.paidOn)}</span><span className="font-semibold tabular-nums">{rupees(p.amount)}</span></span>}
                        description={p.receipt ? `Receipt ${p.receipt}` : undefined}
                      />
                    </li>
                  ))}
                </ul>
                <div className="flex items-baseline justify-between rounded-xl bg-surface/70 px-3 py-2.5 text-sm">
                  <span className="text-muted">Invoice total{o.gstRate ? `, including ${o.gstRate}% GST` : ""}</span>
                  <span className="text-base font-bold tabular-nums">{rupees(total)}</span>
                </div>
              </div>
            ) : <Alert tone="info">No payments to invoice yet. Record the payment on the booking first.</Alert>
          ) : (
            <dl className="space-y-1.5 rounded-xl border border-line/80 p-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">Agreed trip price, with GST</dt><dd className="font-semibold tabular-nums">{o.final.agreedGross == null ? "Not set" : rupees(o.final.agreedGross)}</dd></div>
              {o.prior.map((p) => (
                <div key={p.number} className="flex justify-between gap-3"><dt className="text-muted">Less {p.purpose === "advance" ? "advance" : "part"} invoice {p.number}</dt><dd className="font-semibold tabular-nums">− {rupees(p.total)}</dd></div>
              ))}
              {o.final.chargesTaxable > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-muted">Extra charges, before GST</dt><dd className="font-semibold tabular-nums">{rupees(o.final.chargesTaxable)}</dd></div>
              )}
              <div className="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt className="font-semibold">This invoice, about</dt><dd className="font-bold tabular-nums">{o.final.total == null ? "Set the price first" : rupees(o.final.total)}</dd></div>
            </dl>
          )}
          {purpose === "final" && o.final.agreedGross == null && <Alert tone="warn">This booking has no agreed price. Enter it under Details, or type the amounts into the draft.</Alert>}

          {msg && !msg.ok && <Alert tone="error">{msg.text}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <DialogClose asChild><Button variant="ghost">Not now</Button></DialogClose>
            <Button loading={pending} disabled={purpose !== "final" && selected.length === 0} onClick={create}>Create draft invoice</Button>
          </div>
          <p className="text-xs text-muted">The draft opens next. Check it, then issue it to give it a number.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
