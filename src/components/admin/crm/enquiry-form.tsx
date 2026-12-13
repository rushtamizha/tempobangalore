"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarCheck, CircleAlert, MessageCircle, Phone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { DateTimeField } from "../date-fields";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { convertEnquiryAction, deleteEnquiryAction, saveEnquiryAction } from "@/modules/crm/actions/enquiries";
import { BOOKING_SOURCES, DELETE_TEXT, serviceOptions, whatsappLink, type ServiceType, type TripForm } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { CustomerFields, TripFields, type Airport, type CustomerValue, type LocalPackage } from "./trip-fields";
import { QuotationButton, type QuickQuotationProps } from "./quick-quotation";
import { useCrmAction, useCrmForm } from "./use-crm-form";

export interface EnquiryValue {
  customer: CustomerValue;
  serviceType: ServiceType;
  modelId: string | null;
  trip: TripForm;
  notes: string;
  status: string;
  assignedTo: string | null;
  nextFollowUpAt: string;
  lostReason: string;
  source: string;
  isTest: boolean;
}

const NONE = "none";

/** The way an enquiry moves forward; lost and spam sit outside it. */
const STEPS = [["new", "New"], ["contacted", "Contacted"], ["quoted", "Quoted"], ["converted", "Booked"]] as const;
const NEXT: Record<string, string> = {
  new: "Make the quotation with the blue Create quotation button at the top. Call the customer first if anything is unclear.",
  contacted: "Make the quotation with the blue Create quotation button at the top.",
  quoted: "Send the quotation and follow up until the customer agrees.",
  converted: "Booked. Run the trip from its booking.",
};

/** A follow-up time in India, as the datetime field expects it ("2026-11-28T10:00"). */
function istLocal(daysAhead: number, hour: number) {
  const d = new Date(Date.now() + 330 * 60_000);
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}
const FOLLOW_UPS: [string, () => string][] = [["Tomorrow, 10 am", () => istLocal(1, 10)], ["In 3 days", () => istLocal(3, 10)], ["Next week", () => istLocal(7, 10)]];

export function EnquiryForm({ id, initial, models, airports, packages, staff, booked }: {
  id: string | null; initial: EnquiryValue; models: { id: string; name: string; seats: number }[]; airports: Airport[]; packages: LocalPackage[];
  staff: { id: string; full_name: string }[]; booked: boolean;
}) {
  const f = useCrmForm(initial, "enq");
  const { v, set, errors } = f;
  const [losing, setLosing] = useState(false);
  const [reason, setReason] = useState("");
  const closed = v.status === "closed" || v.status === "spam";
  const at = STEPS.findIndex(([k]) => k === v.status);
  /** Change the stage and save straight away (with any other edits on screen). */
  const stage = (status: string, extra: Partial<EnquiryValue> = {}) => {
    const next = { ...v, ...extra, status };
    f.setV(next);
    f.save(() => saveEnquiryAction({ id, ...next }), "Stage updated", () => { f.reset(next); f.router.refresh(); });
  };
  return (
    <form noValidate className="space-y-4 sm:space-y-6" onSubmit={(e) => {
      e.preventDefault();
      f.save(() => saveEnquiryAction({ id, ...v }), id ? "Enquiry saved" : "Enquiry added", (r) => (id ? f.router.refresh() : f.router.replace(`/admin/enquiries/${r.id}`)));
    }}>
      {id && (
        <Panel title="Stage" description="Where this enquiry stands and what to do next.">
          {closed ? (
            <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{v.status === "spam" ? "Marked as spam." : `Marked lost${v.lostReason ? `: ${v.lostReason}` : "."}`}
            </p>
          ) : (
            <>
              <ol className="grid grid-cols-4 gap-2" aria-label="Enquiry stage">
                {STEPS.map(([k, label], i) => {
                  const state = i < at ? "done" : i === at ? "current" : "todo";
                  return (
                    <li key={k} className="min-w-0" aria-current={state === "current" ? "step" : undefined}>
                      <span className={cn("block h-1.5 rounded-full", state === "done" ? "bg-emerald-500" : state === "current" ? "bg-brand-500" : "bg-line")} aria-hidden />
                      <span className={cn("mt-1.5 block truncate text-xs", state === "current" ? "font-semibold text-ink" : state === "done" ? "text-emerald-700" : "text-muted")}>{label}</span>
                    </li>
                  );
                })}
              </ol>
              {NEXT[v.status] && (
                <p className="mt-3.5 flex items-start gap-2 rounded-xl bg-brand-50/60 px-3 py-2.5 text-sm text-ink">
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden /><span><span className="font-semibold">Next:</span> {NEXT[v.status]}</span>
                </p>
              )}
            </>
          )}
          {!booked && (
            <div className="mt-3 flex flex-wrap gap-2">
              {/* The quotation itself is made with the blue button at the top of the page, which also marks the lead Quoted. */}
              {v.status === "new" && <Button type="button" size="sm" variant="outline" disabled={f.pending} onClick={() => stage("contacted")}>Mark contacted</Button>}
              {!closed && !losing && <Button type="button" size="sm" variant="danger-ghost" disabled={f.pending} onClick={() => setLosing(true)}>Mark lost</Button>}
              {v.status === "new" && !losing && <Button type="button" size="sm" variant="ghost" disabled={f.pending} onClick={() => stage("spam")}>Spam</Button>}
              {closed && <Button type="button" size="sm" variant="outline" disabled={f.pending} onClick={() => stage("contacted", { lostReason: "" })}>Reopen</Button>}
            </div>
          )}
          {losing && (
            <div className="mt-3 space-y-2 rounded-xl border border-red-200 bg-red-50/40 p-3">
              <FormRow label="Why it was lost" htmlFor="enq-lostReason-quick">
                <Input id="enq-lostReason-quick" value={reason} maxLength={300} placeholder="Booked elsewhere, price, dates changed…" onChange={(e) => setReason(e.target.value)} />
              </FormRow>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="danger" disabled={reason.trim().length < 3 || f.pending} onClick={() => { stage("closed", { lostReason: reason.trim() }); setLosing(false); }}>Mark lost</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setLosing(false)}>Keep it open</Button>
              </div>
            </div>
          )}
        </Panel>
      )}
      <Panel title="Follow-up" description="When to contact the customer next, and who handles it." tone="brand">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Next follow-up" htmlFor="enq-nextFollowUpAt" error={errors.nextFollowUpAt} help="Shows on the dashboard and the Tasks page when it's due.">
            <DateTimeField id="enq-nextFollowUpAt" title="Next follow-up" clearable value={v.nextFollowUpAt} onChange={(nextFollowUpAt) => set({ nextFollowUpAt })} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {FOLLOW_UPS.map(([label, at]) => (
                <button key={label} type="button" onClick={() => set({ nextFollowUpAt: at() })}
                  className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs text-ink/80 transition-colors hover:border-ink/20 hover:bg-surface">{label}</button>
              ))}
              {v.nextFollowUpAt && <button type="button" onClick={() => set({ nextFollowUpAt: "" })} className="rounded-lg px-2 py-1 text-xs text-muted hover:text-ink">Clear</button>}
            </div>
          </FormRow>
          <FormRow label="Handled by" htmlFor="enq-assignedTo">
            <Select id="enq-assignedTo" value={v.assignedTo ?? NONE} onValueChange={(a) => set({ assignedTo: a === NONE ? null : a })}
              options={[{ value: NONE, label: "Owner" }, ...staff.map((s) => ({ value: s.id, label: s.full_name }))]} />
          </FormRow>
          {v.status === "closed" && (
            <FormRow label="Why it was lost" htmlFor="enq-lostReason" required error={errors.lostReason}>
              <Input id="enq-lostReason" value={v.lostReason} maxLength={300} placeholder="Booked elsewhere, price, dates changed…" onChange={(e) => set({ lostReason: e.target.value })} />
            </FormRow>
          )}
          {!id && (
            <FormRow label="How the customer reached us" htmlFor="enq-source">
              <Select id="enq-source" value={v.source} onValueChange={(s) => set({ source: s })} options={BOOKING_SOURCES.map((s) => ({ value: s.value, label: s.label }))} />
            </FormRow>
          )}
        </div>
      </Panel>
      <Panel title="Customer" description="Found by mobile number. A new number adds a new customer.">
        <CustomerFields value={v.customer} onChange={(customer) => set({ customer })} errors={errors} prefix="enq" billing={false} lockPhone={Boolean(id)} />
      </Panel>
      <Panel title="Trip" description="What the customer asked for. The quotation starts from it.">
        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Service" htmlFor="enq-serviceType">
            <Select id="enq-serviceType" value={v.serviceType} onValueChange={(s) => set({ serviceType: s as ServiceType })} options={serviceOptions(v.serviceType)} />
          </FormRow>
          <FormRow label="Vehicle type" htmlFor="enq-modelId" error={errors.modelId}>
            <Select id="enq-modelId" value={v.modelId ?? NONE} onValueChange={(m) => set({ modelId: m === NONE ? null : m })}
              options={[{ value: NONE, label: "Not decided yet" }, ...models.map((m) => ({ value: m.id, label: m.name, hint: `${m.seats} seats` }))]} />
          </FormRow>
        </div>
        <TripFields service={v.serviceType} value={v.trip} onChange={(trip) => set({ trip })} errors={errors} prefix="enq" airports={airports} packages={packages} />
        <div className="mt-4">
          <FormRow label="Notes" htmlFor="enq-notes">
            <Textarea id="enq-notes" rows={3} value={v.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} />
          </FormRow>
        </div>
        {!id && <div className="mt-4"><Checkbox checked={v.isTest} onCheckedChange={(c) => set({ isTest: c })} label="This is a test enquiry" /></div>}
      </Panel>
      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">{id ? "Save changes" : "Add enquiry"}</Button>
        <SaveStatus dirty={f.dirty} msg={f.msg} isNew={!id} />
      </ActionBar>
    </form>
  );
}

/** Delete a lead after a confirmation (owner only). */
function DeleteLead({ id, name, booked }: { id: string; name: string; booked: boolean }) {
  const act = useCrmAction();
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="danger-ghost" size="sm" className="h-10"><Trash2 aria-hidden /> Delete</Button></DialogTrigger>
      <DialogContent title={`Delete the lead from ${name}?`} side="bottom" className="dialog-anim sm:max-w-md"
        description={booked
          ? "This removes the enquiry and its follow-up tasks. The booking made from it stays, with its quotation, invoices and payments. It can't be undone."
          : `${DELETE_TEXT.enquiry} It can't be undone.`}>
        <div className="space-y-4">
          {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <DialogClose asChild><Button variant="ghost">Keep the lead</Button></DialogClose>
            <Button variant="danger" loading={act.pending} onClick={() => act.run(() => deleteEnquiryAction(id), "Lead deleted", () => act.router.replace("/admin"))}>Delete lead</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Header actions for an enquiry. The blue button is the next step: Create quotation for a new lead, then Send
 * quotation once it exists. Book now stays for trips agreed on the phone; Delete is for the owner.
 */
export function EnquiryActions({ id, phone, name, bookingId, quotation, quote, canDelete }: {
  id: string; phone: string; name: string; bookingId: string | null;
  quotation: { id: string; number: string } | null; quote: QuickQuotationProps | null; canDelete: boolean;
}) {
  const [price, setPrice] = useState("");
  const [confirmNow, setConfirmNow] = useState(false);
  const act = useCrmAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size="sm" className="h-10 bg-white"><a href={`tel:${phone}`}><Phone aria-hidden /> Call</a></Button>
      <Button asChild variant="success" size="sm" className="h-10"><a href={whatsappLink(phone, `Hi ${name}, thank you for your enquiry. `)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>
      {canDelete && <DeleteLead id={id} name={name} booked={Boolean(bookingId)} />}
      {bookingId ? (
        <Button asChild size="sm" className="h-10"><Link href={`/admin/bookings/${bookingId}`}>Open booking <ArrowRight aria-hidden /></Link></Button>
      ) : (
        <>
          <Dialog>
            <DialogTrigger asChild><Button variant="outline" size="sm" className="h-10 bg-white"><CalendarCheck aria-hidden /> Book now</Button></DialogTrigger>
            <DialogContent title="Book this trip" description="Creates a booking from the trip details saved on this enquiry. Save any changes first." side="bottom" className="dialog-anim sm:max-w-md">
              <div className="space-y-4">
                <FormRow label="Agreed price, including GST (₹)" htmlFor="enq-price" help="Leave empty if the price isn't agreed yet.">
                  <Input id="enq-price" type="number" min={0} step="any" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                </FormRow>
                <Checkbox checked={confirmNow} onCheckedChange={setConfirmNow} label="Mark the booking as confirmed" description="Leave unticked to send a quotation first." />
                {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                  <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
                  <Button loading={act.pending} onClick={() => act.run(() => convertEnquiryAction({ id, customerTotal: price === "" ? null : Number(price), confirm: confirmNow }), "Booking created", (r) => act.router.push(`/admin/bookings/${r.id}`))}>Create booking</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          {/* The blue next-step button, always last so it sits in the same place. */}
          <QuotationButton quotation={quotation} quote={quote} />
        </>
      )}
    </div>
  );
}
