"use client";

import Link from "next/link";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { DateField } from "../date-fields";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { convertQuotationAction, deleteQuotationAction, saveQuotationAction, setQuotationStatusAction } from "@/modules/crm/actions/quotations";
import { quotationNote, serviceOptions, termLines, termsError, type ServiceType, type TripForm } from "@/modules/crm/shared";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { LinesEditor, OfferPriceField, TotalsPreview, offerDiscount, offerFor, type LineValue } from "./lines-editor";
import { ShareMenu } from "./share-menu";
import { CustomerFields, TripFields, type Airport, type CustomerValue, type LocalPackage } from "./trip-fields";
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
  /** The terms box, one term per line. It starts from the default quotation terms in Billing. */
  terms: string;
  isTest: boolean;
}

const NONE = "none";

export function QuotationForm({ id, initial, locked, models, airports, packages, gst, canSaveTerms = false }: {
  id: string | null; initial: QuotationValue; locked: boolean; models: { id: string; name: string; seats: number }[];
  airports: Airport[]; packages: LocalPackage[]; gst: { registered: boolean; rate: number };
  /** The owner can also make the edited terms the default for new quotations. */
  canSaveTerms?: boolean;
}) {
  const f = useCrmForm(initial, "qt");
  const [offer, setOffer] = useState(() => offerFor(initial.lines, initial.discount));
  const [saveTerms, setSaveTerms] = useState(false);
  const { v, set, errors } = f;
  return (
    <form noValidate className="space-y-4 sm:space-y-6" onSubmit={(e) => {
      e.preventDefault();
      f.save(() => saveQuotationAction({ id, ...v, terms: termLines(v.terms), saveTermsAsDefault: saveTerms || undefined }),
        id ? "Saved. Send it from Send and follow up." : "Quotation created",
        (r) => { setSaveTerms(false); if (id) f.router.refresh(); else f.router.replace(`/admin/quotations/${r.id}`); });
    }}>
      <fieldset disabled={locked} className="min-w-0 space-y-4 sm:space-y-6">
        <Panel title="Customer" description="Found by mobile number. A new number adds a new customer.">
          <CustomerFields value={v.customer} onChange={(customer) => set({ customer })} errors={errors} prefix="qt" />
        </Panel>
        <Panel title="Trip" description="Service, vehicle type, places and times. The quotation prints these.">
          <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormRow label="Service" htmlFor="qt-serviceType">
              {/* The note an outstation quotation starts with follows the service until someone edits it. */}
              <Select id="qt-serviceType" value={v.serviceType} disabled={locked} options={serviceOptions(v.serviceType)}
                onValueChange={(s) => set({ serviceType: s as ServiceType, ...(v.notes === quotationNote(v.serviceType) && { notes: quotationNote(s) }) })} />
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
            <LinesEditor lines={v.lines} onChange={(lines) => set({ lines, discount: offerDiscount(lines, offer) })} errors={errors} prefix="qt" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-4">
                <OfferPriceField id="qt-discount" value={offer} error={errors.discount} beforeGst={gst.registered}
                  onChange={(o) => { setOffer(o); set({ discount: offerDiscount(v.lines, o) }); }} />
                <FormRow label="Valid until" htmlFor="qt-validUntil" error={errors.validUntil}>
                  <DateField id="qt-validUntil" value={v.validUntil} onChange={(validUntil) => set({ validUntil })} />
                </FormRow>
              </div>
              <TotalsPreview lines={v.lines} discount={v.discount} registered={gst.registered} rate={gst.rate} />
            </div>
            <FormRow label="Notes on the quotation (one per line)" htmlFor="qt-notes" help="For example: includes driver, fuel and AC.">
              <Textarea id="qt-notes" rows={3} value={v.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} />
            </FormRow>
            <FormRow label="Terms and cancellation policy (one per line)" htmlFor="qt-terms" error={termsError(errors)} help="Printed on this quotation. Changes here apply to this quotation only.">
              <Textarea id="qt-terms" rows={4} value={v.terms} maxLength={4800} onChange={(e) => set({ terms: e.target.value })} />
            </FormRow>
            {canSaveTerms && !locked && <Checkbox checked={saveTerms} onCheckedChange={setSaveTerms} label="Use these terms for future quotations too" />}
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

/** The booking a quotation sits on, if it has one. */
export interface QuotationBooking { id: string; reference: string; status: string }

/** Where the quotation stands on the Bookings list, in one line above the button that opens the booking. */
function bookingNote(status: string, b: QuotationBooking) {
  if (status === "accepted") return `The customer said yes. It belongs to booking ${b.reference} now.`;
  if (b.status === "pending_confirmation") {
    return `On the Bookings list under Quoted as ${b.reference}. When the customer says yes, confirm the booking there and this quotation turns Accepted. If they say no, decline the request there.`;
  }
  return `Linked to booking ${b.reference}.`;
}

/** Send it, follow its booking under Quoted, record a no, or delete it (an accepted one: the owner only). */
export function QuotationActions({ id, status, booking, number = null, canDeleteAccepted = false }: {
  id: string; status: string; booking: QuotationBooking | null; number?: string | null; canDeleteAccepted?: boolean;
}) {
  const act = useCrmAction();
  const [deleting, setDeleting] = useState(false);
  const closed = status === "rejected" || status === "expired";
  return (
    <Panel title="Send and follow up" bodyClassName="space-y-3">
      <ShareMenu type="quotation" id={id} />
      {status === "draft" && <p className="text-xs text-muted">Not sent yet, or changed since it was last sent. Sending it marks it Sent.</p>}
      {booking ? (
        <div className="space-y-2.5 border-t border-line pt-3">
          <p className="text-sm text-ink/85">{bookingNote(status, booking)}</p>
          <Button asChild size="sm"><Link href={`/admin/bookings/${booking.id}`}>Open the booking</Link></Button>
        </div>
      ) : status !== "accepted" && (
        <div className="space-y-3 border-t border-line pt-3">
          <p className="text-sm text-ink/85">
            {closed
              ? "The customer said no, or it ran out. Reopen it if they come back."
              : "Not on the Bookings list yet. Add it to put the trip under Quoted, then confirm the booking there when the customer says yes."}
          </p>
          <div className="flex flex-wrap gap-2">
            {!closed && <Button size="sm" loading={act.pending} onClick={() => act.run(() => convertQuotationAction({ id }), "Added under Quoted", (r) => act.router.push(`/admin/bookings/${r.id}`))}>Add to bookings</Button>}
            {!closed && <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(() => setQuotationStatusAction({ id, status: "rejected" }), "Marked as rejected")}>Customer said no</Button>}
            {closed && <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(() => setQuotationStatusAction({ id, status: "sent" }), "Reopened")}>Reopen</Button>}
          </div>
        </div>
      )}
      {(status !== "accepted" || canDeleteAccepted) && (
        <div className="border-t border-line pt-3">
          <Button size="sm" variant="danger-ghost" onClick={() => setDeleting(true)}><Trash2 aria-hidden /> Delete quotation</Button>
        </div>
      )}
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
      <DeleteQuotationDialog target={deleting ? { id, number, accepted: status === "accepted" } : null} onClose={() => setDeleting(false)} onDeleted={() => act.router.replace("/admin/quotations")} />
    </Panel>
  );
}

/** Confirm and delete a quotation in a pop-up (a sheet on phones). Used on the quotation page and in the list. */
export function DeleteQuotationDialog({ target, onClose, onDeleted }: {
  target: { id: string; number: string | null; accepted?: boolean } | null; onClose: () => void; onDeleted: () => void;
}) {
  const act = useCrmAction();
  return (
    <Dialog open={target !== null} onOpenChange={(o) => { if (!o) { act.setMsg(null); onClose(); } }}>
      {target && (
        <DialogContent side="bottom" title={target.number ? `Delete quotation ${target.number}?` : "Delete this quotation?"}
          description={target.accepted
            ? "The customer accepted it. The booking stays with its price, invoices and payments, and no longer shows a quotation. The quotation's link stops working for the customer. This can't be undone."
            : "It leaves the list and its link stops working for the customer. The customer, and any enquiry or booking it came from, stay. This can't be undone."}>
          <div className="space-y-4">
            {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <DialogClose asChild><Button variant="ghost">Keep it</Button></DialogClose>
              <Button variant="danger" loading={act.pending} onClick={() => act.run(() => deleteQuotationAction(target.id), "Quotation deleted", () => onDeleted())}>Delete quotation</Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
