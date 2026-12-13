"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveCustomerAction } from "@/modules/crm/actions/customers";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { useCrmForm } from "./use-crm-form";
import { AddressInput } from "@/components/booking/location-input";

export interface CustomerValue { fullName: string; email: string; company: string; gstin: string; state: string; billingAddress: string }

/** The customer's Details tab: contact and billing, with one Save bar like the booking's Details tab. */
export function CustomerForm({ id, phone, initial }: { id: string; phone: string; initial: CustomerValue }) {
  const f = useCrmForm(initial, "cu");
  const { v, set, errors: e } = f;
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); f.save(() => saveCustomerAction({ id, ...v }), "Customer saved"); }} noValidate className="space-y-4 sm:space-y-6">
      <Panel title="Contact" description="The mobile number is how we find this customer, so it can't be changed here.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Name" htmlFor={f.fid("fullName")} error={e.fullName} required>
            <Input id={f.fid("fullName")} value={v.fullName} maxLength={80} onChange={(x) => set({ fullName: x.target.value })} />
          </FormRow>
          <FormRow label="Mobile" htmlFor="cu-phone">
            <Input id="cu-phone" value={phone} readOnly className="bg-surface/60" />
          </FormRow>
          <FormRow label="Email" htmlFor={f.fid("email")} error={e.email} help="Invoices and vouchers are emailed here.">
            <Input id={f.fid("email")} type="email" inputMode="email" value={v.email} maxLength={120} onChange={(x) => set({ email: x.target.value })} />
          </FormRow>
        </div>
      </Panel>
      <Panel title="Billing" description="Used on quotations and invoices for this customer's bookings.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Company name (for company bookings)" htmlFor={f.fid("company")} error={e.company}>
            <Input id={f.fid("company")} value={v.company} maxLength={120} onChange={(x) => set({ company: x.target.value })} />
          </FormRow>
          <FormRow label="Company GSTIN" htmlFor={f.fid("gstin")} error={e.gstin} help="Only for companies that want GST credit.">
            <Input id={f.fid("gstin")} value={v.gstin} maxLength={15} className="uppercase" onChange={(x) => set({ gstin: x.target.value.toUpperCase() })} />
          </FormRow>
          <FormRow label="State" htmlFor={f.fid("state")} error={e.state}>
            <Input id={f.fid("state")} value={v.state} maxLength={60} placeholder="Karnataka" onChange={(x) => set({ state: x.target.value })} />
          </FormRow>
          <FormRow label="Billing address" htmlFor={f.fid("billingAddress")} error={e.billingAddress} wide>
            <AddressInput id={f.fid("billingAddress")} value={v.billingAddress} invalid={Boolean(e.billingAddress)} onChange={(billingAddress) => set({ billingAddress })} />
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
