"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "../date-fields";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { recordVendorPaymentAction } from "@/modules/crm/actions/money";
import { PAYMENT_MODES, rupees, todayIST } from "@/modules/crm/shared";
import { FormRow } from "../ui";
import { useCrmForm } from "./use-crm-form";

export type VendorOption = { id: string; name: string };

/**
 * A payment to a vendor that isn't for one booking (an advance or a monthly settlement), in a sheet on the right.
 * Mount it to open it; `onClose` unmounts it, so every opening starts with an empty form.
 */
export function VendorPaymentSheet({ vendors, vendorId = "", onClose }: { vendors: VendorOption[]; vendorId?: string; onClose: () => void }) {
  const blank = { vendorId, amount: "", paidOn: todayIST(), mode: "bank_transfer", reference: "", notes: "" };
  const f = useCrmForm(blank, "vpf", false);
  const [done, setDone] = useState<string | null>(null);
  const vendorName = (id: string) => vendors.find((x) => x.id === id)?.name ?? "the vendor";
  const save = () => f.save(
    () => recordVendorPaymentAction({ ...f.v, vendorId: f.v.vendorId || "missing", bookingId: null, amount: Number(f.v.amount || 0) }),
    "Payment recorded",
    () => {
      setDone(`Payment of ${rupees(Number(f.v.amount))} to ${vendorName(f.v.vendorId)} recorded.`);
      f.reset({ ...blank, vendorId: f.v.vendorId });
      f.router.refresh();
    },
  );

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title="Record a payment to a vendor"
      subtitle="For one trip, record it on the booking instead so the trip's balance updates."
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
      {done ? (
        <Alert tone="success">{done}</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <FormRow label="Vendor" htmlFor="vpf-vendorId" required error={f.errors.vendorId}>
            <Select id="vpf-vendorId" value={f.v.vendorId} placeholder="Choose the vendor" onValueChange={(x) => f.set({ vendorId: x })} options={vendors.map((x) => ({ value: x.id, label: x.name }))} />
          </FormRow>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormRow label="Amount (₹)" htmlFor="vpf-amount" required error={f.errors.amount}>
              <Input id="vpf-amount" type="number" min={0} step="any" inputMode="decimal" value={f.v.amount} onChange={(e) => f.set({ amount: e.target.value })} />
            </FormRow>
            <FormRow label="Date" htmlFor="vpf-paidOn" error={f.errors.paidOn}>
              <DateField id="vpf-paidOn" value={f.v.paidOn} max={todayIST()} onChange={(paidOn) => f.set({ paidOn })} />
            </FormRow>
          </div>
          <FormRow label="Paid by" htmlFor="vpf-mode">
            <Select id="vpf-mode" value={f.v.mode} onValueChange={(m) => f.set({ mode: m })} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} />
          </FormRow>
          <FormRow label="Reference" htmlFor="vpf-reference" help="UTR, cheque number or receipt number.">
            <Input id="vpf-reference" value={f.v.reference} maxLength={120} onChange={(e) => f.set({ reference: e.target.value })} />
          </FormRow>
          <FormRow label="Note" htmlFor="vpf-notes"><Input id="vpf-notes" value={f.v.notes} maxLength={500} onChange={(e) => f.set({ notes: e.target.value })} /></FormRow>
          {f.msg && !f.msg.ok && <Alert tone="error">{f.msg.text}</Alert>}
        </div>
      )}
    </Sheet>
  );
}

/** The page's "Record payment" button and the sheet it opens. */
export function RecordVendorPayment({ vendors }: { vendors: VendorOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" className="h-10" disabled={!vendors.length} onClick={() => setOpen(true)}><Plus aria-hidden /> Record payment</Button>
      {open && <VendorPaymentSheet vendors={vendors} onClose={() => setOpen(false)} />}
    </>
  );
}
