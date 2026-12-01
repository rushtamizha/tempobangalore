"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { convertQuotationAction, saveQuotationAction, setQuotationStatusAction } from "@/modules/crm/actions/quotations";
import { type ServiceType, type TripForm } from "@/modules/crm/shared";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { LinesEditor, TotalsPreview, type LineValue } from "./lines-editor";
import { ShareMenu } from "./share-menu";
import { CustomerFields, SERVICE_OPTIONS, TripFields, type Airport, type CustomerValue, type LocalPackage } from "./trip-fields";
import { useCrmAction, useCrmForm } from "./use-crm-form";

export interface QuotationValue {
  enquiryId: string | null;
  customer: CustomerValue;
  serviceType: ServiceType;
  modelId: string | null;
  trip: TripForm;
  lines: LineValue[];
  discount: number;
  validUntil: string;
  notes: string;
  isTest: boolean;
}

const NONE = "none";

export function QuotationForm({ id, initial, locked, models, airports, packages, gst }: {
  id: string | null; initial: QuotationValue; locked: boolean; models: { id: string; name: string; seats: number }[];
  airports: Airport[]; packages: LocalPackage[]; gst: { registered: boolean; rate: number };
}) {
  const f = useCrmForm(initial, "qt");
  const { v, set, errors } = f;
  return (
    <form noValidate className="space-y-4 sm:space-y-6" onSubmit={(e) => {
      e.preventDefault();
      f.save(() => saveQuotationAction({ id, ...v }), id ? "Quotation saved" : "Quotation created", (r) => (id ? f.router.refresh() : f.router.replace(`/admin/quotations/${r.id}`)));
    }}>
      <fieldset disabled={locked} className="min-w-0 space-y-4 sm:space-y-6">
        <Panel title="Customer">
          <CustomerFields value={v.customer} onChange={(customer) => set({ customer })} errors={errors} prefix="qt" />
        </Panel>
        <Panel title="Trip">
          <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormRow label="Service" htmlFor="qt-serviceType">
              <Select id="qt-serviceType" value={v.serviceType} disabled={locked} onValueChange={(s) => set({ serviceType: s as ServiceType })} options={SERVICE_OPTIONS} />
            </FormRow>
            <FormRow label="Vehicle type" htmlFor="qt-modelId" error={errors.modelId}>
              <Select id="qt-modelId" value={v.modelId ?? NONE} disabled={locked} onValueChange={(m) => set({ modelId: m === NONE ? null : m })}
                options={[{ value: NONE, label: "Choose the vehicle" }, ...models.map((m) => ({ value: m.id, label: m.name, hint: `${m.seats} seats` }))]} />
            </FormRow>
          </div>
          <TripFields service={v.serviceType} value={v.trip} onChange={(trip) => set({ trip })} errors={errors} prefix="qt" airports={airports} packages={packages} />
        </Panel>
        <Panel title="Price" description={gst.registered ? `Amounts are before GST. ${gst.rate}% GST is added on top.` : "No GST is added."}>
          <div className="space-y-4">
            <LinesEditor lines={v.lines} onChange={(lines) => set({ lines })} errors={errors} prefix="qt" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-4">
                <FormRow label="Discount before GST (₹)" htmlFor="qt-discount" error={errors.discount}>
                  <Input id="qt-discount" type="number" min={0} step="any" inputMode="decimal" value={v.discount} onChange={(e) => set({ discount: Number(e.target.value || 0) })} />
                </FormRow>
                <FormRow label="Valid until" htmlFor="qt-validUntil" error={errors.validUntil}>
                  <Input id="qt-validUntil" type="date" value={v.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
                </FormRow>
              </div>
              <TotalsPreview lines={v.lines} discount={v.discount} registered={gst.registered} rate={gst.rate} />
            </div>
            <FormRow label="Notes on the quotation (one per line)" htmlFor="qt-notes" help="For example: includes driver, fuel and AC.">
              <Textarea id="qt-notes" rows={3} value={v.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} />
            </FormRow>
            {!id && <Checkbox checked={v.isTest} onCheckedChange={(c) => set({ isTest: c })} label="This is a test quotation" />}
          </div>
        </Panel>
      </fieldset>
      {!locked && (
        <ActionBar>
          <Button type="submit" loading={f.pending} className="max-sm:flex-1">{id ? "Save changes" : "Create quotation"}</Button>
          <SaveStatus dirty={f.dirty} msg={f.msg} isNew={!id} />
        </ActionBar>
      )}
    </form>
  );
}

/** Send it, record the answer, or turn an accepted quotation into a booking. */
export function QuotationActions({ id, status, bookingId }: { id: string; status: string; bookingId: string | null }) {
  const act = useCrmAction();
  const [confirmNow, setConfirmNow] = useState(true);
  return (
    <Panel title="Send and follow up" bodyClassName="space-y-3">
      <ShareMenu type="quotation" id={id} />
      {bookingId ? (
        <Button asChild size="sm"><Link href={`/admin/bookings/${bookingId}`}>Open the booking</Link></Button>
      ) : (
        <div className="space-y-3 border-t border-line/70 pt-3">
          <p className="text-sm font-semibold">Customer said yes?</p>
          <Checkbox checked={confirmNow} onCheckedChange={setConfirmNow} label="Mark the booking as confirmed" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={act.pending} onClick={() => act.run(() => convertQuotationAction({ id, confirm: confirmNow }), "Booking created", (r) => act.router.push(`/admin/bookings/${r.id}`))}>Make the booking</Button>
            {status !== "rejected" && <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(() => setQuotationStatusAction({ id, status: "rejected" }), "Marked as rejected")}>Customer said no</Button>}
            {status === "rejected" && <Button size="sm" variant="ghost" loading={act.pending} onClick={() => act.run(() => setQuotationStatusAction({ id, status: "sent" }), "Reopened")}>Reopen</Button>}
          </div>
        </div>
      )}
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
    </Panel>
  );
}
