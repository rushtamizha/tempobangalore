"use client";

import { useState } from "react";
import { Check, Copy, FileText, MessageCircle, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { shareLinkAction } from "@/modules/crm/actions/documents";
import { createBookingQuotationAction, createLeadQuotationAction } from "@/modules/crm/actions/quotations";
import { computeTotals } from "@/modules/crm/documents/model";
import { rupees, termLines, termsError, whatsappLink } from "@/modules/crm/shared";
import { FormRow } from "../ui";
import { useCrmAction } from "./use-crm-form";

/** A vehicle to quote for, with the website fare for this trip (before GST) when the tariff can price it. */
export type QuoteVehicle = { id: string; name: string; seats: number; fare: number | null };

export interface QuickQuotationProps {
  /** A booking request from the Bookings section, or a lead. */
  target: { kind: "booking" | "enquiry"; id: string };
  vehicles: QuoteVehicle[];
  defaultVehicleId: string | null;
  /** "Round trip", "Airport transfer"… used in the first price line. */
  serviceLabel: string;
  /** What the customer asked for, shown at the top so nobody re-types it. */
  trip: string[];
  gst: { registered: boolean; rate: number };
  validDays: number;
  /** The note the form starts with, such as what an outstation price leaves out. Staff can change it. */
  notes?: string;
  /** The default quotation terms from Billing. The form starts with them; staff can change them for this quotation. */
  terms: string[];
  /** The owner can also make the edited terms the default for new quotations. */
  canSaveTerms?: boolean;
  /** The price already agreed on this booking, before GST. The first line starts with it for the booked vehicle. */
  agreedPrice?: number | null;
  /** The booking is already confirmed: the quotation records the agreed price and is saved as accepted. */
  confirmed?: boolean;
}

type Line = { label: string; amount: string };
export type Shared = { number: string; total: number | null; url: string; message: string; phone: string };

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
/** The PDF opens on this site's own address, so it works while testing too; WhatsApp gets the public link. */
const pdfPath = (url: string) => { try { return new URL(url).pathname; } catch { return url; } };

/** WhatsApp, PDF and copy buttons for a quotation that is ready to send. */
export function ShareButtons({ s }: { s: Shared }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <Button asChild variant="success"><a href={whatsappLink(s.phone, s.message)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> Send on WhatsApp</a></Button>
      <Button asChild variant="outline"><a href={pdfPath(s.url)} target="_blank" rel="noopener"><FileText aria-hidden /> Open PDF</a></Button>
      <Button type="button" variant="outline" onClick={() => navigator.clipboard?.writeText(s.url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}

/** The quotation form: vehicle, price lines with an amount each (no quantity), offer price and the live final amount. */
function QuoteForm({ q, onDone }: { q: QuickQuotationProps; onDone: (s: Shared) => void }) {
  const first = q.vehicles.find((x) => x.id === q.defaultVehicleId) ?? q.vehicles[0];
  // The agreed price belongs to the booked vehicle; another vehicle starts from its website fare.
  const priceFor = (vh: QuoteVehicle | undefined) => (vh && vh.id === q.defaultVehicleId && q.agreedPrice != null ? q.agreedPrice : vh?.fare ?? null);
  const lineFor = (vh: QuoteVehicle | undefined): Line => {
    const price = priceFor(vh);
    return { label: `${q.serviceLabel}${vh ? ` · ${vh.name}` : ""}`, amount: price != null ? String(price) : "" };
  };
  const [vehicleId, setVehicleId] = useState(first?.id ?? "");
  const [lines, setLines] = useState<Line[]>([lineFor(first)]);
  const [touched, setTouched] = useState(false);
  const [offer, setOffer] = useState("");
  const [days, setDays] = useState(String(q.validDays));
  const [notes, setNotes] = useState(q.notes ?? "");
  const [terms, setTerms] = useState(q.terms.join("\n"));
  const [saveTerms, setSaveTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const act = useCrmAction();

  const subtotal = lines.reduce((s, l) => s + num(l.amount), 0);
  const discount = offer.trim() === "" ? 0 : Math.max(0, Math.round((subtotal - num(offer)) * 100) / 100);
  const t = computeTotals(lines.map((l) => ({ label: l.label, amount: num(l.amount) })), discount, { registered: q.gst.registered, rate: q.gst.rate, intraState: true });

  const chooseVehicle = (id: string) => {
    setVehicleId(id);
    // The first line follows the vehicle until someone edits it by hand.
    if (!touched) setLines((ls) => [lineFor(q.vehicles.find((x) => x.id === id)), ...ls.slice(1)]);
  };
  const setLine = (i: number, patch: Partial<Line>) => {
    if (i === 0) setTouched(true);
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    setErrors({});
  };
  const submit = () => {
    setErrors({});
    act.run(async () => {
      const fields = {
        modelId: vehicleId, lines: lines.map((l) => ({ label: l.label, amount: num(l.amount) })),
        offer: offer.trim() === "" ? null : num(offer), validDays: Number(days), notes,
        terms: termLines(terms), saveTermsAsDefault: saveTerms || undefined,
      };
      const r = q.target.kind === "booking"
        ? await createBookingQuotationAction({ bookingId: q.target.id, ...fields })
        : await createLeadQuotationAction({ enquiryId: q.target.id, ...fields });
      if (!r.ok) setErrors(r.fieldErrors ?? {});
      return r;
    }, "Quotation ready", (r) => onDone(r.data as Shared));
  };

  return (
    <div className="space-y-4">
      {q.trip.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-surface/70 px-3.5 py-3 text-sm text-ink/85">
          {q.trip.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      <FormRow label="Vehicle" htmlFor="qq-vehicle" error={errors.modelId} required>
        <Select id="qq-vehicle" value={vehicleId} onValueChange={chooseVehicle}
          options={q.vehicles.map((x) => ({ value: x.id, label: x.name, hint: x.fare != null ? `Website fare ${rupees(x.fare)}` : `${x.seats} seats` }))} />
      </FormRow>

      <div className="space-y-2">
        <p className="text-[13px] font-medium text-ink/75">Price{q.gst.registered ? ` (before ${q.gst.rate}% GST)` : ""}</p>
        {errors.lines && <p className="text-xs font-medium text-red-600" role="alert">{errors.lines}</p>}
        <ol className="space-y-2">
          {lines.map((l, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-start gap-2">
              <div className="min-w-0">
                <label htmlFor={`qq-lines.${i}.label`} className="sr-only">Line {i + 1}</label>
                <Input id={`qq-lines.${i}.label`} value={l.label} maxLength={200} placeholder="Driver allowance, toll estimate…"
                  aria-invalid={Boolean(errors[`lines.${i}.label`])} onChange={(e) => setLine(i, { label: e.target.value })} />
                {errors[`lines.${i}.label`] && <p className="mt-1 text-xs text-red-600">{errors[`lines.${i}.label`]}</p>}
              </div>
              <div>
                <label htmlFor={`qq-lines.${i}.amount`} className="sr-only">Amount for line {i + 1}</label>
                <Input id={`qq-lines.${i}.amount`} type="number" min={0} step="any" inputMode="decimal" placeholder="₹ Amount" value={l.amount}
                  aria-invalid={Boolean(errors[`lines.${i}.amount`])} onChange={(e) => setLine(i, { amount: e.target.value })} />
                {errors[`lines.${i}.amount`] && <p className="mt-1 text-xs text-red-600">{errors[`lines.${i}.amount`]}</p>}
              </div>
              <Button type="button" variant="ghost" size="icon" className="mt-1" disabled={lines.length === 1} aria-label={`Remove line ${i + 1}`}
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 aria-hidden /></Button>
            </li>
          ))}
        </ol>
        <Button type="button" variant="outline" size="sm" disabled={lines.length >= 20} onClick={() => setLines((ls) => [...ls, { label: "", amount: "" }])}>
          <Plus aria-hidden /> Add line
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormRow label={`Offer price (optional${q.gst.registered ? ", before GST" : ""})`} htmlFor="qq-offer" error={errors.offer} help="Type the lower price if you give a discount.">
          <Input id="qq-offer" type="number" min={0} step="any" inputMode="decimal" value={offer} onChange={(e) => { setOffer(e.target.value); setErrors({}); }} />
        </FormRow>
        <FormRow label="Valid for" htmlFor="qq-days">
          <Select id="qq-days" value={days} onValueChange={setDays}
            options={[...new Set([3, 7, 15, 30, q.validDays])].sort((a, b) => a - b).map((d) => ({ value: String(d), label: `${d} days` }))} />
        </FormRow>
      </div>

      <dl className="space-y-1.5 rounded-xl bg-surface/60 p-3 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted">Amount</dt><dd className="font-medium tabular-nums">{rupees(t.subtotal)}</dd></div>
        {t.discount > 0 && <div className="flex justify-between gap-3"><dt className="text-muted">Offer discount</dt><dd className="font-medium text-emerald-700 tabular-nums">− {rupees(t.discount)}</dd></div>}
        {q.gst.registered && <div className="flex justify-between gap-3"><dt className="text-muted">GST {q.gst.rate}%</dt><dd className="font-medium tabular-nums">{rupees(t.cgst + t.sgst + t.igst)}</dd></div>}
        <div className="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt className="font-semibold">Final amount</dt><dd className="font-semibold tabular-nums">{rupees(t.total)}</dd></div>
      </dl>

      <FormRow label="Note for the customer (optional)" htmlFor="qq-notes">
        <Textarea id="qq-notes" rows={2} value={notes} maxLength={2000} placeholder="Tolls and parking are extra." onChange={(e) => setNotes(e.target.value)} />
      </FormRow>

      <FormRow label="Terms and cancellation policy (one per line)" htmlFor="qq-terms" error={termsError(errors)} help="Printed on this quotation. Changes here apply to this quotation only.">
        <Textarea id="qq-terms" rows={4} value={terms} maxLength={4800} onChange={(e) => { setTerms(e.target.value); setErrors({}); }} />
      </FormRow>
      {q.canSaveTerms && <Checkbox checked={saveTerms} onCheckedChange={setSaveTerms} label="Use these terms for future quotations too" />}

      {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
        <Button loading={act.pending} disabled={!vehicleId || subtotal <= 0} onClick={submit}>Create quotation</Button>
      </div>
    </div>
  );
}

/**
 * The lead screen's blue button. Before a quotation exists it is Create quotation (the form above); after, it is
 * Send quotation (WhatsApp, PDF, copy link). One component for both, so the "ready to send" panel stays open while
 * the page refreshes behind it. With `createOnly` (a confirmed booking) the button goes once the quotation exists,
 * but a panel that is open stays until it is closed.
 */
export function QuotationButton({ quotation, quote, secondary = false, createOnly = false }: {
  quotation: { id: string; number: string } | null; quote: QuickQuotationProps | null; secondary?: boolean; createOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState<Shared | null>(null);
  const [shared, setShared] = useState<Shared | null>(null);
  const act = useCrmAction();
  if (!quotation && !quote) return null;
  const hidden = createOnly && Boolean(quotation);
  if (hidden && !open) return null;

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (o && quotation && !made && !shared) {
      act.run(() => shareLinkAction({ type: "quotation", id: quotation.id }), "Link ready",
        (r) => setShared({ number: quotation.number, total: null, ...(r.data as { url: string; message: string; phone: string }) }));
    }
    // After making one, reload so the progress and the button move on; the panel then offers Send quotation.
    if (!o && made) { setMade(null); act.router.refresh(); }
  };
  const sending = made ?? shared;
  const creating = !made && !quotation && quote;
  const title = made ? `Quotation ${made.number} is ready` : quotation ? `Send quotation ${quotation.number}` : "Create quotation";
  const description = made
    ? `${made.total != null ? `${rupees(made.total)}. ` : ""}${quote?.confirmed ? "" : quote?.target.kind === "enquiry" ? "The trip is on the Bookings list under Quoted now. " : "It is marked Quoted now. "}Send it to the customer.`
    : quotation ? "Share it with the customer, then follow up until they agree."
      : quote?.agreedPrice != null ? "The customer, trip and agreed price come from this booking. Change the price if you need to."
        : `The customer and trip come from this ${quote?.target.kind === "booking" ? "booking" : "lead"}. Enter the price; the final amount is worked out for you.`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {!hidden && (
        <DialogTrigger asChild>
          <Button size="sm" variant={secondary ? "outline" : "primary"} className={secondary ? "h-10 bg-white" : "h-10"}>{quotation ? <><Send aria-hidden /> Send quotation</> : <><FileText aria-hidden /> Create quotation</>}</Button>
        </DialogTrigger>
      )}
      <DialogContent title={title} description={description} side="bottom" className={creating ? "dialog-anim sm:max-w-2xl" : "dialog-anim sm:max-w-lg"}>
        {creating ? <QuoteForm q={quote} onDone={setMade} /> : (
          <div className="space-y-4">
            {sending ? <ShareButtons s={sending} /> : act.msg && !act.msg.ok ? <Alert tone="error">{act.msg.text}</Alert> : <p className="text-sm text-muted">Getting the link…</p>}
            <div className="flex justify-end"><DialogClose asChild><Button variant="ghost">{made ? "Done" : "Close"}</Button></DialogClose></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
