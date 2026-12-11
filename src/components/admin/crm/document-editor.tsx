"use client";

import { useConfirm } from "@/components/admin/confirm";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { DateField } from "../date-fields";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cancelDocumentAction, createNoteAction, deleteDraftAction, issueDocumentAction, saveDraftAction } from "@/modules/crm/actions/documents";
import { termLines, termsError, todayIST } from "@/modules/crm/shared";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { LinesEditor, OfferPriceField, TotalsPreview, offerDiscount, offerFor, type LineValue } from "./lines-editor";
import { ShareMenu } from "./share-menu";
import { useCrmAction, useCrmForm } from "./use-crm-form";

export interface DraftValue { docDate: string; lines: LineValue[]; discount: number; notes: string; terms: string }

/** Edit a draft, then issue it. Issuing numbers the document and locks it for good. */
export function DraftEditor({ id, bookingId, kindLabel, initial, tax, canBilling, showTerms = false, canSaveTerms = false }: {
  id: string; bookingId: string; kindLabel: string; initial: DraftValue; tax: { registered: boolean; rate: number; intraState: boolean }; canBilling: boolean;
  /** Invoices and proformas: a terms box, starting from the default invoice terms in Billing. */
  showTerms?: boolean;
  /** The owner can also make the edited terms the default for new invoices. */
  canSaveTerms?: boolean;
}) {
  const f = useCrmForm(initial, "doc");
  const act = useCrmAction();
  const ask = useConfirm();
  const [offer, setOffer] = useState(() => offerFor(initial.lines, initial.discount));
  const [saveTerms, setSaveTerms] = useState(false);
  const payload = () => ({
    id, docDate: f.v.docDate, lines: f.v.lines, discount: f.v.discount, notes: f.v.notes.split("\n").map((x) => x.trim()).filter(Boolean),
    ...(showTerms ? { terms: termLines(f.v.terms), saveTermsAsDefault: saveTerms || undefined } : {}),
  });
  const issue = async () => {
    if (f.dirty) { f.setMsg({ ok: false, text: "Save your changes before issuing." }); return; }
    if (!(await ask({ title: `Issue this ${kindLabel.toLowerCase()}?`, description: "It gets the next number and can't be edited afterwards.", confirmLabel: `Issue ${kindLabel.toLowerCase()}` }))) return;
    act.run(() => issueDocumentAction(id), `${kindLabel} issued`);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); f.save(() => saveDraftAction(payload()), "Draft saved", () => setSaveTerms(false)); }} noValidate className="space-y-4 sm:space-y-6">
      <Panel title="Draft" description="Amounts are before GST. Change anything, save, then issue.">
        <div className="space-y-4">
          <FormRow label="Document date" htmlFor={f.fid("docDate")} error={f.errors.docDate} help="Decides the financial year in the number.">
            <div className="sm:max-w-56"><DateField id={f.fid("docDate")} value={f.v.docDate} max={todayIST()} onChange={(docDate) => f.set({ docDate })} disabled={!canBilling} /></div>
          </FormRow>
          <LinesEditor lines={f.v.lines} onChange={(lines) => f.set({ lines, discount: offerDiscount(lines, offer) })} errors={f.errors} prefix="doc" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <OfferPriceField id={f.fid("discount")} value={offer} error={f.errors.discount} beforeGst={tax.registered}
              onChange={(o) => { setOffer(o); f.set({ discount: offerDiscount(f.v.lines, o) }); }} />
            <TotalsPreview lines={f.v.lines} discount={f.v.discount} {...tax} />
          </div>
          <FormRow label="Notes on the document (one per line)" htmlFor={f.fid("notes")}>
            <Textarea id={f.fid("notes")} rows={3} value={f.v.notes} maxLength={2000} onChange={(e) => f.set({ notes: e.target.value })} />
          </FormRow>
          {showTerms && (
            <FormRow label="Terms and cancellation policy (one per line)" htmlFor={f.fid("terms")} error={termsError(f.errors)} help={`Printed on this ${kindLabel.toLowerCase()}. Changes here apply to this one only.`}>
              <Textarea id={f.fid("terms")} rows={4} value={f.v.terms} maxLength={4800} onChange={(e) => f.set({ terms: e.target.value })} />
            </FormRow>
          )}
          {showTerms && canSaveTerms && canBilling && <Checkbox checked={saveTerms} onCheckedChange={setSaveTerms} label="Use these terms for future invoices too" />}
        </div>
      </Panel>
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
      {canBilling && (
        <ActionBar>
          <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save draft</Button>
          <Button type="button" variant="secondary" loading={act.pending} onClick={issue}>Issue {kindLabel.toLowerCase()}</Button>
          <Button asChild variant="ghost" size="sm"><a href={`/api/admin/documents/document/${id}`} target="_blank" rel="noopener">Preview PDF</a></Button>
          <Button type="button" variant="danger-ghost" size="sm" loading={act.pending}
            onClick={async () => { if (await ask({ title: "Delete this draft?", description: "This can't be undone.", confirmLabel: "Delete draft", danger: true })) act.run(() => deleteDraftAction(id), "Draft deleted", () => act.router.replace(`/admin/bookings/${bookingId}`)); }}>Delete draft</Button>
          <SaveStatus dirty={f.dirty} msg={f.msg} />
        </ActionBar>
      )}
    </form>
  );
}

/** Issued document: send it, and correct it only through credit or debit notes. */
export function IssuedActions({ id, kind, status, canBilling }: { id: string; kind: string; status: string; canBilling: boolean }) {
  const act = useCrmAction();
  const [mode, setMode] = useState<"" | "note" | "cancel">("");
  const [note, setNote] = useState({ kind: "credit_note", label: "", amount: "" });
  const [reason, setReason] = useState("");
  return (
    <Panel title="Send and correct" bodyClassName="space-y-3">
      <ShareMenu type="document" id={id} canSend={status === "issued"} />
      {canBilling && status === "issued" && kind === "invoice" && mode !== "note" && (
        <Button size="sm" variant="outline" onClick={() => setMode("note")}>Raise a credit or debit note</Button>
      )}
      {canBilling && status === "issued" && kind === "proforma" && mode !== "cancel" && (
        <Button size="sm" variant="danger-soft" onClick={() => setMode("cancel")}>Cancel this proforma</Button>
      )}
      {mode === "note" && (
        <div className="space-y-3 rounded-xl border border-line bg-surface/30 p-3">
          <FormRow label="Type" htmlFor="note-kind">
            <Select id="note-kind" size="sm" value={note.kind} onValueChange={(k) => setNote({ ...note, kind: k })}
              options={[{ value: "credit_note", label: "Credit note (reduce the bill, e.g. refund or discount)" }, { value: "debit_note", label: "Debit note (bill more, e.g. extra km found later)" }]} />
          </FormRow>
          <FormRow label="What it's for" htmlFor="note-label"><Input id="note-label" value={note.label} maxLength={200} onChange={(e) => setNote({ ...note, label: e.target.value })} /></FormRow>
          <FormRow label="Amount before GST (₹)" htmlFor="note-amount"><Input id="note-amount" type="number" min={0} step="any" inputMode="decimal" value={note.amount} onChange={(e) => setNote({ ...note, amount: e.target.value })} /></FormRow>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={act.pending} onClick={() => act.run(() => createNoteAction({ parentId: id, kind: note.kind, label: note.label, amount: Number(note.amount || 0) }), "Draft note created", (r) => act.router.push(`/admin/invoices/${r.id}`))}>Create draft note</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("")}>Close</Button>
          </div>
        </div>
      )}
      {mode === "cancel" && (
        <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/40 p-3">
          <FormRow label="Reason" htmlFor="cancel-reason"><Input id="cancel-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></FormRow>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="danger" loading={act.pending} disabled={reason.trim().length < 3} onClick={() => act.run(() => cancelDocumentAction({ id, reason }), "Proforma cancelled", () => { setMode(""); act.router.refresh(); })}>Cancel proforma</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("")}>Keep it</Button>
          </div>
        </div>
      )}
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
    </Panel>
  );
}
