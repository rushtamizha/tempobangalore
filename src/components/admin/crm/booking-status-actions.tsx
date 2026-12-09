"use client";

import * as P from "@radix-ui/react-popover";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Ban, Check, ChevronRight, Copy, ExternalLink, MoreHorizontal, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { deleteBookingAction, moveBookingAction } from "@/modules/crm/actions/bookings";
import { DELETE_TEXT } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { FormRow } from "../ui";
import { useRecordTabs } from "./record-tabs";
import { useCrmAction } from "./use-crm-form";

interface Move {
  to: string;
  label: string;
  place: "primary" | "secondary" | "menu";
  title: string;
  description: string;
  confirm: string;
  danger?: boolean;
  /** Uses what's saved in Details, so unsaved edits there must be saved first. */
  needsSavedDetails?: boolean;
}

const CANCEL: Move = {
  to: "cancelled", label: "Cancel booking", place: "menu", danger: true, title: "Cancel this booking?",
  description: "The booking stays on record with the reason. Record any refund under Money.", confirm: "Cancel booking",
};

const MOVES: Record<string, Move[]> = {
  pending_confirmation: [
    { to: "confirmed", label: "Confirm booking", place: "primary", title: "Confirm this booking?", description: "Do this once the customer has agreed the trip and price.", confirm: "Confirm booking" },
    { to: "declined", label: "Decline", place: "secondary", title: "Decline this request?", description: "Use this when we can't do the trip.", confirm: "Decline request", danger: true },
    CANCEL,
  ],
  confirmed: [
    { to: "assigned", label: "Mark vehicle assigned", place: "primary", title: "Mark the vehicle as assigned?", description: "Uses the vehicle and driver saved in Details. They print on the customer's voucher.", confirm: "Mark assigned", needsSavedDetails: true },
    CANCEL,
  ],
  assigned: [
    { to: "in_progress", label: "Start trip", place: "primary", title: "Start the trip?", description: "Records the start time. Add the opening km in Details.", confirm: "Start trip" },
    { to: "completed", label: "Mark completed", place: "secondary", title: "Mark the trip completed?", description: "Records the end time. Then issue the invoice and collect the balance.", confirm: "Mark completed", needsSavedDetails: true },
    { to: "confirmed", label: "Remove vehicle and driver", place: "menu", title: "Remove the vehicle and driver?", description: "The booking goes back to confirmed. The vendor stays.", confirm: "Remove them" },
    CANCEL,
  ],
  in_progress: [
    { to: "completed", label: "Mark completed", place: "primary", title: "Mark the trip completed?", description: "Records the end time. Then issue the invoice and collect the balance.", confirm: "Mark completed", needsSavedDetails: true },
    CANCEL,
  ],
};
const NOTIFY = new Set(["confirmed", "assigned", "completed", "cancelled", "declined"]);

/**
 * Status buttons for the booking header. Each change is confirmed in a dialog and logged with the user's name.
 * `next` holds the next-step buttons (Create quotation, then the booking's steps). `lead` says one of them is the blue
 * button, so the usual status button turns plain, and `hide` leaves out status changes those steps make themselves.
 */
export function BookingStatusActions({ bookingId, reference, status, hasEmail, links, next, lead, hide, canDelete = false, deleteImpact }: {
  bookingId: string; reference: string; status: string; hasEmail: boolean; links: { href: string; label: string }[];
  next?: ReactNode; lead?: boolean; hide?: string[];
  /** The owner can delete a booking at any status. `deleteImpact` names the invoices and payments that go with it. */
  canDelete?: boolean; deleteImpact?: string | null;
}) {
  const moves = (MOVES[status] ?? []).filter((m) => !hide?.includes(m.to));
  const quiet = lead ?? Boolean(next);
  const [active, setActive] = useState<Move | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const del = useCrmAction();
  const primary = moves.find((m) => m.place === "primary");
  const secondary = moves.filter((m) => m.place === "secondary");
  const menu = moves.filter((m) => m.place === "menu");

  const copy = async () => {
    await navigator.clipboard.writeText(reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
      {secondary.map((m) => (
        <Button key={m.to} variant={m.danger ? "danger-soft" : "outline"} className="max-sm:flex-1" onClick={() => setActive(m)}>{m.label}</Button>
      ))}
      {primary && (
        <Button variant={quiet ? "outline" : "primary"} className={cn("max-sm:flex-1", quiet && "bg-white")} onClick={() => setActive(primary)}>
          {primary.label} {!quiet && <ChevronRight aria-hidden />}
        </Button>
      )}
      {next}
      <P.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <P.Trigger asChild>
          <Button variant="outline" size="icon" aria-label="More actions" className="shrink-0"><MoreHorizontal aria-hidden /></Button>
        </P.Trigger>
        <P.Portal>
          <P.Content align="end" sideOffset={6} className="z-50 w-60 rounded-xl border border-line bg-white p-1.5 text-sm">
            <button type="button" onClick={copy} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-surface">
              {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4 text-muted" aria-hidden />}
              {copied ? "Copied" : "Copy booking reference"}
            </button>
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-surface">
                <ExternalLink className="size-4 text-muted" aria-hidden /> {l.label}
              </Link>
            ))}
            {menu.length > 0 && <div className="my-1 h-px bg-line" role="separator" />}
            {menu.map((m) => (
              <button key={m.to} type="button" onClick={() => { setMenuOpen(false); setActive(m); }}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left", m.danger ? "text-red-600 hover:bg-red-50" : "hover:bg-surface")}>
                {m.danger ? <Ban className="size-4" aria-hidden /> : <Undo2 className="size-4 text-muted" aria-hidden />} {m.label}
              </button>
            ))}
            {canDelete && (
              <button type="button" onClick={() => { setMenuOpen(false); setDeleting(true); }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-red-600 hover:bg-red-50">
                <Trash2 className="size-4" aria-hidden /> Delete booking
              </button>
            )}
          </P.Content>
        </P.Portal>
      </P.Root>
      <Dialog open={active !== null} onOpenChange={(o) => !o && setActive(null)}>
        {active && <MoveDialog key={active.to} move={active} bookingId={bookingId} hasEmail={hasEmail} onDone={() => setActive(null)} />}
      </Dialog>
      <Dialog open={deleting} onOpenChange={(o) => { setDeleting(o); if (!o) del.setMsg(null); }}>
        <DialogContent side="bottom" title={`Delete booking ${reference}?`}
          description={`${DELETE_TEXT.booking} It can't be undone.`}>
          <div className="space-y-4">
            {deleteImpact && <Alert tone="warn">{deleteImpact}</Alert>}
            {del.msg && !del.msg.ok && <Alert tone="error">{del.msg.text}</Alert>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <DialogClose asChild><Button variant="ghost">Keep the booking</Button></DialogClose>
              <Button variant="danger" loading={del.pending} onClick={() => del.run(() => deleteBookingAction(bookingId), "Booking deleted", () => del.router.replace("/admin/bookings"))}>Delete booking</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MoveDialog({ move, bookingId, hasEmail, onDone }: { move: Move; bookingId: string; hasEmail: boolean; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [charge, setCharge] = useState("");
  const [notify, setNotify] = useState(hasEmail && NOTIFY.has(move.to));
  const { run, msg, pending, router } = useCrmAction();
  const detailsDirty = Boolean(useRecordTabs()?.flags.details);
  const blocked = Boolean(move.needsSavedDetails && detailsDirty);
  const cancelling = move.to === "cancelled";

  const submit = () => run(() => moveBookingAction({
    bookingId, to: move.to, note: note || undefined, notify,
    ...(cancelling ? { cancellationReason: reason, cancellationCharge: charge === "" ? undefined : Number(charge) } : {}),
  }), "Status updated", () => { onDone(); router.refresh(); });

  return (
    <DialogContent side="bottom" title={move.title} description={move.description}>
      <div className="space-y-4">
        {blocked && <Alert tone="warn">You have unsaved changes in Details. Save them first so this step uses them.</Alert>}
        {cancelling && (
          <>
            <FormRow label="Reason for cancelling" htmlFor="mv-reason" required>
              <Input id="mv-reason" value={reason} maxLength={500} autoFocus onChange={(e) => setReason(e.target.value)} />
            </FormRow>
            <FormRow label="Cancellation charge, including GST (₹)" htmlFor="mv-charge" help="Leave empty if nothing is charged.">
              <Input id="mv-charge" type="number" min={0} step="any" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} />
            </FormRow>
          </>
        )}
        <FormRow label={cancelling ? "Note (optional)" : "Note for the history (optional)"} htmlFor="mv-note" help={notify ? "Also included in the email to the customer." : undefined}>
          <Textarea id="mv-note" rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </FormRow>
        {NOTIFY.has(move.to) && (
          <div className="rounded-xl border border-line bg-surface/40 px-3.5 py-3">
            <Switch checked={notify} disabled={!hasEmail} onCheckedChange={setNotify}
              label="Email the customer" description={hasEmail ? "Sends the status update to the customer's email." : "This booking has no customer email."} />
          </div>
        )}
        {msg && !msg.ok && <Alert tone="error">{msg.text}</Alert>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <DialogClose asChild><Button variant="ghost">Keep as is</Button></DialogClose>
          <Button variant={move.danger ? "danger" : "primary"} loading={pending} disabled={blocked || (cancelling && reason.trim().length < 3)} onClick={submit}>
            {move.confirm}
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}
