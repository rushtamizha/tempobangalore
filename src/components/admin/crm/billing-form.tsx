"use client";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { saveBillingAction } from "@/modules/crm/actions/billing";
import type { BillingSettings } from "@/modules/crm/documents/model";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { useCrmForm } from "./use-crm-form";
import { AddressInput } from "@/components/booking/location-input";

type Value = Omit<BillingSettings, "invoiceTerms" | "quotationTerms" | "voucherNotes"> & { invoiceTerms: string; quotationTerms: string; voucherNotes: string };

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function BillingForm({ initial }: { initial: BillingSettings }) {
  const f = useCrmForm<Value>({ ...initial, invoiceTerms: initial.invoiceTerms.join("\n"), quotationTerms: initial.quotationTerms.join("\n"), voucherNotes: initial.voucherNotes.join("\n") }, "bill");
  const { v, set, errors: e } = f;
  const text = (k: keyof Value, label: string, opts: { help?: string; max?: number; required?: boolean; placeholder?: string; upper?: boolean } = {}) => (
    <FormRow label={label} htmlFor={f.fid(String(k))} error={e[String(k)]} help={opts.help} required={opts.required}>
      <Input id={f.fid(String(k))} value={String(v[k] ?? "")} maxLength={opts.max ?? 120} placeholder={opts.placeholder} className={opts.upper ? "uppercase" : undefined}
        onChange={(x) => set({ [k]: opts.upper ? x.target.value.toUpperCase() : x.target.value } as Partial<Value>)} />
    </FormRow>
  );
  const prefix = (k: keyof Value["prefixes"], label: string) => (
    <FormRow label={label} htmlFor={f.fid(`prefixes.${k}`)} error={e[`prefixes.${k}`]}>
      <Input id={f.fid(`prefixes.${k}`)} value={v.prefixes[k]} maxLength={6} className="uppercase" onChange={(x) => set({ prefixes: { ...v.prefixes, [k]: x.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") } })} />
    </FormRow>
  );
  const bank = (k: keyof Value["bank"], label: string, upper = false) => (
    <FormRow label={label} htmlFor={f.fid(`bank.${k}`)} error={e[`bank.${k}`]}>
      <Input id={f.fid(`bank.${k}`)} value={v.bank[k]} maxLength={120} className={upper ? "uppercase" : undefined} onChange={(x) => set({ bank: { ...v.bank, [k]: upper ? x.target.value.toUpperCase() : x.target.value } })} />
    </FormRow>
  );
  return (
    <form noValidate className="space-y-4 sm:space-y-6" onSubmit={(ev) => {
      ev.preventDefault();
      f.save(() => saveBillingAction({ ...v, invoiceTerms: lines(v.invoiceTerms), quotationTerms: lines(v.quotationTerms), voucherNotes: lines(v.voucherNotes) }), "Billing details saved");
    }}>
      {!v.taxConfirmed && <Alert tone="warn">Ask your accountant to check the GST rate, SAC code and state code below, then switch on “Checked by our accountant”.</Alert>}
      <Panel title="Business" description="Printed at the top of every invoice, receipt, voucher and quotation.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {text("legalName", "Registered business name", { required: true, help: "As on the GST certificate." })}
          {text("brandName", "Brand name", { required: true, max: 60 })}
          {text("tagline", "Line under the brand name")}
          {text("website", "Website", { max: 80 })}
          <FormRow label="Address" htmlFor={f.fid("address")} error={e.address} required wide>
            <AddressInput id={f.fid("address")} value={v.address} invalid={Boolean(e.address)} onChange={(address) => set({ address })} />
          </FormRow>
          {text("stateName", "State", { required: true, max: 40 })}
          {text("stateCode", "State code", { help: "Two digits. Karnataka is 29.", max: 2 })}
          {text("phone", "Phone", { max: 30 })}
          {text("email", "Email")}
        </div>
      </Panel>
      <Panel title="GST" description="Whether invoices add GST, and the tax details they print.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><Switch checked={v.gstRegistered} onCheckedChange={(c) => set({ gstRegistered: c })} label="Registered under GST" description="When on, invoices show GSTIN and add GST. When off, documents say no GST is charged." /></div>
          {text("gstin", "GSTIN", { max: 15, upper: true, placeholder: "29ABCDE1234F1Z5" })}
          {text("pan", "PAN", { max: 10, upper: true, help: "Printed only when there is no GSTIN." })}
          <FormRow label="GST rate (%)" htmlFor={f.fid("gstRate")} error={e.gstRate} help="5% is common for passenger transport without input tax credit. Your accountant confirms this.">
            <Input id={f.fid("gstRate")} type="number" min={0} max={28} step="0.5" value={v.gstRate} onChange={(x) => set({ gstRate: Number(x.target.value || 0) })} />
          </FormRow>
          {text("sac", "SAC code", { max: 8, help: "996601 is rental of road vehicles with operator." })}
          <div className="md:col-span-2"><Switch checked={v.taxConfirmed} onCheckedChange={(c) => set({ taxConfirmed: c })} label="Checked by our accountant" description="Turn on once the rate, SAC and state code are confirmed." /></div>
        </div>
      </Panel>
      <Panel title="Document numbers" description="Numbers run per financial year, e.g. TTB/26-27/0001. Change a prefix only at the start of a year.">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {prefix("invoice", "Invoices")}{prefix("credit", "Credit notes")}
          {prefix("debit", "Debit notes")}{prefix("receipt", "Receipts")}{prefix("quotation", "Quotations")}
        </div>
      </Panel>
      <Panel title="Bank and UPI" description="Shown on invoices and vouchers while money is still due.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {bank("accountName", "Account name")}{bank("bankName", "Bank")}{bank("accountNumber", "Account number")}{bank("ifsc", "IFSC", true)}{bank("upiId", "UPI ID")}
        </div>
      </Panel>
      <Panel title="Wording" description="The signature name, terms and notes printed on quotations, invoices and vouchers.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {text("signatoryName", "Signatory name")}
          {text("signatoryTitle", "Signatory title", { max: 60 })}
          <FormRow label="Invoice terms (one per line)" htmlFor={f.fid("invoiceTerms")} error={e.invoiceTerms} wide help="Use your actual booking and cancellation policy.">
            <Textarea id={f.fid("invoiceTerms")} rows={4} value={v.invoiceTerms} onChange={(x) => set({ invoiceTerms: x.target.value })} />
          </FormRow>
          <FormRow label="Quotation terms (one per line)" htmlFor={f.fid("quotationTerms")} error={e.quotationTerms} wide>
            <Textarea id={f.fid("quotationTerms")} rows={4} value={v.quotationTerms} onChange={(x) => set({ quotationTerms: x.target.value })} />
          </FormRow>
          <FormRow label="Voucher notes (one per line)" htmlFor={f.fid("voucherNotes")} error={e.voucherNotes} wide help="For example, where the driver meets the customer.">
            <Textarea id={f.fid("voucherNotes")} rows={3} value={v.voucherNotes} onChange={(x) => set({ voucherNotes: x.target.value })} />
          </FormRow>
          {text("thanks", "Thank-you line in the footer", { max: 160 })}
          <FormRow label="Quotations are valid for (days)" htmlFor={f.fid("quoteValidDays")} error={e.quoteValidDays}>
            <Input id={f.fid("quoteValidDays")} type="number" min={1} max={90} value={v.quoteValidDays} onChange={(x) => set({ quoteValidDays: Number(x.target.value || 7) })} />
          </FormRow>
        </div>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save changes</Button>
        <SaveStatus dirty={f.dirty} msg={f.msg} />
      </ActionBar>
    </form>
  );
}
