"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormRow, Panel } from "./ui";
import { Alert } from "@/components/ui/misc";
import { resendEmailAction, saveInternalNotes, transitionBookingAction } from "@/modules/admin/actions";
import { useTransitionRouter } from "@/lib/use-transition-router";

const NEXT: Record<string, { to: string; label: string; variant?: "danger" | "outline" }[]> = {
  pending_confirmation: [{ to: "confirmed", label: "Confirm booking" }, { to: "declined", label: "Decline", variant: "outline" }, { to: "cancelled", label: "Cancel", variant: "danger" }],
  confirmed: [{ to: "completed", label: "Mark completed", variant: "outline" }, { to: "cancelled", label: "Cancel", variant: "danger" }],
  assigned: [{ to: "completed", label: "Mark completed" }, { to: "confirmed", label: "Unassign vehicle", variant: "outline" }, { to: "cancelled", label: "Cancel", variant: "danger" }],
};

export function BookingActions({ bookingId, status, vehicles, currentVehicle }: {
  bookingId: string; status: string; currentVehicle: string | null;
  vehicles: { id: string; registration_no: string; status: string; conflict: string | null }[];
}) {
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [vehicle, setVehicle] = useState(currentVehicle ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { pending, start, refresh } = useTransitionRouter();

  const run = (to: string, vehicleId?: string) => {
    if ((to === "cancelled" || to === "declined") && !confirm(`Are you sure you want to mark this booking as ${to}?`)) return;
    start(async () => {
      const r = await transitionBookingAction({ bookingId, to, note: note || undefined, vehicleId, notify });
      setMsg(r.ok ? { ok: true, text: "Booking updated" } : { ok: false, text: r.error });
      if (r.ok) { setNote(""); refresh(); }
    });
  };

  const canAssign = status === "confirmed" || status === "assigned";
  return (
    <Panel title="Actions" description="Change the booking status or assign a vehicle." tone="brand" bodyClassName="space-y-4">
      <FormRow label="Note to include (optional)" htmlFor="status-note">
        <Textarea id="status-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Shown to the customer in the status email" />
      </FormRow>
      <Checkbox checked={notify} onCheckedChange={setNotify} label="Email the customer about this change" />
      <div className="flex flex-wrap gap-2">
        {(NEXT[status] ?? []).map((a) => <Button key={a.to} variant={a.variant ?? "primary"} size="sm" loading={pending} onClick={() => run(a.to)}>{a.label}</Button>)}
        {!NEXT[status] && <p className="text-sm text-muted">No further status changes available.</p>}
      </div>
      {canAssign && (
        <div className="space-y-2 border-t border-line/70 pt-4">
          <FormRow label="Assign vehicle" htmlFor="assign-vehicle">
            <Select id="assign-vehicle" size="sm" value={vehicle} onValueChange={setVehicle} placeholder="Select vehicle…"
              options={vehicles.map((v) => ({
                value: v.id, label: v.registration_no, disabled: Boolean(v.conflict) || v.status !== "active",
                hint: v.conflict ? `Busy: ${v.conflict}` : v.status !== "active" ? v.status : "Available",
              }))} />
          </FormRow>
          <Button size="sm" variant="secondary" disabled={!vehicle} loading={pending} onClick={() => run("assigned", vehicle)}>Assign vehicle</Button>
          {!vehicles.length && <p className="text-xs text-muted">No physical vehicles registered for this model. Add them under Fleet → Physical Vehicles.</p>}
        </div>
      )}
      {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
    </Panel>
  );
}

export function InternalNotes({ bookingId, initial }: { bookingId: string; initial: string }) {
  const [notes, setNotes] = useState(initial);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Panel title="Internal notes" description="Visible to admins only." bodyClassName="space-y-3">
      <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Internal notes" placeholder="Visible to admins only" />
      <div className="flex items-center gap-3">
        <Button size="sm" variant="secondary" loading={pending} onClick={() => start(async () => { const r = await saveInternalNotes(bookingId, notes); setSaved(r.ok ? "Saved" : r.error); })}>Save notes</Button>
        {saved && <span className="text-sm text-muted" role="status">{saved}</span>}
      </div>
    </Panel>
  );
}

export function ResendButton({ emailId }: { emailId: string }) {
  const { pending, start, refresh } = useTransitionRouter();
  return <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => { await resendEmailAction(emailId); refresh(); })}>Resend</Button>;
}
