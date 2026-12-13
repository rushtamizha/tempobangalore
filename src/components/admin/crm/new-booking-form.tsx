"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { createBookingAction } from "@/modules/crm/actions/bookings";
import { BOOKING_SOURCES, emptyCustomer, emptyTrip, serviceOptions, type ServiceType, type TripForm } from "@/modules/crm/shared";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { CustomerFields, TripFields, type Airport, type CustomerValue, type LocalPackage } from "./trip-fields";
import { useCrmForm } from "./use-crm-form";

interface Value {
  customer: CustomerValue;
  serviceType: ServiceType;
  modelId: string;
  trip: TripForm;
  customerTotal: number | null;
  source: string;
  notes: string;
  isTest: boolean;
  confirm: boolean;
}

export function NewBookingForm({ models, airports, packages }: { models: { id: string; name: string; seats: number }[]; airports: Airport[]; packages: LocalPackage[] }) {
  const f = useCrmForm<Value>({
    customer: emptyCustomer(), serviceType: "round_trip", modelId: "", trip: emptyTrip(), customerTotal: null,
    source: "phone", notes: "", isTest: false, confirm: false,
  }, "nb");
  const { v, set, errors } = f;
  return (
    <form noValidate className="space-y-4 sm:space-y-6" onSubmit={(e) => {
      e.preventDefault();
      f.save(() => createBookingAction(v), "Booking added", (r) => f.router.replace(`/admin/bookings/${r.id}`));
    }}>
      <Panel title="Customer" description="Found by mobile number. A new number adds a new customer.">
        <CustomerFields value={v.customer} onChange={(customer) => set({ customer })} errors={errors} prefix="nb" />
      </Panel>
      <Panel title="Trip" description="Service, vehicle type, places and times. The voucher and invoices print these.">
        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Service" htmlFor="nb-serviceType">
            <Select id="nb-serviceType" value={v.serviceType} onValueChange={(s) => set({ serviceType: s as ServiceType })} options={serviceOptions(v.serviceType)} />
          </FormRow>
          <FormRow label="Vehicle type" htmlFor="nb-modelId" required error={errors.modelId}>
            <Select id="nb-modelId" value={v.modelId} placeholder="Choose the vehicle" onValueChange={(m) => set({ modelId: m })}
              options={models.map((m) => ({ value: m.id, label: m.name, hint: `${m.seats} seats` }))} />
          </FormRow>
        </div>
        <TripFields service={v.serviceType} value={v.trip} onChange={(trip) => set({ trip })} errors={errors} prefix="nb" airports={airports} packages={packages} />
      </Panel>
      <Panel title="Price and source" description="The agreed price includes GST. Invoices use it.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Agreed price, including GST (₹)" htmlFor="nb-customerTotal" error={errors.customerTotal} help="Leave empty if the price isn't agreed yet.">
            <Input id="nb-customerTotal" type="number" min={0} step="any" inputMode="decimal" value={v.customerTotal ?? ""} onChange={(e) => set({ customerTotal: e.target.value === "" ? null : Number(e.target.value) })} />
          </FormRow>
          <FormRow label="How the customer reached us" htmlFor="nb-source">
            <Select id="nb-source" value={v.source} onValueChange={(s) => set({ source: s })} options={BOOKING_SOURCES.map((s) => ({ value: s.value, label: s.label }))} />
          </FormRow>
          <FormRow label="Notes from the customer" htmlFor="nb-notes" wide>
            <Textarea id="nb-notes" rows={2} value={v.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} />
          </FormRow>
          <div className="space-y-3 md:col-span-2">
            <Checkbox checked={v.confirm} onCheckedChange={(c) => set({ confirm: c })} label="Mark as confirmed now" description="Leave unticked to send a quotation first. The booking then waits for the customer to agree." />
            <Checkbox checked={v.isTest} onCheckedChange={(c) => set({ isTest: c })} label="This is a test booking" description="Test bookings use TEST- document numbers and can be wiped with one click later." />
          </div>
        </div>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Add booking</Button>
        <SaveStatus dirty={f.dirty} msg={f.msg} isNew />
      </ActionBar>
    </form>
  );
}
