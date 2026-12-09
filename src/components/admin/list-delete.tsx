"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/misc";
import { checkDeleteAction, type DeleteCheck } from "@/modules/admin/delete-check";
import type { Result } from "@/modules/crm/server/common";
import { useCrmAction } from "./crm/use-crm-form";

/** The row a list wants to delete: its id, how to name it in the title, and what deleting it does. */
export type DeleteTarget = { id: string; name: string; description: string };

/**
 * The pop-up behind a list row's Delete, in the same style as Delete on a record's page: what goes with the record,
 * then Keep or Delete. With `check`, it first asks the server what else goes ("Its 2 bookings are deleted too") and
 * whether this person may delete it. A sheet on phones.
 */
export function ListDeleteDialog({ target, noun, check, action, onClose, onDeleted }: {
  target: DeleteTarget | null;
  /** What one record is called, lower case: "payment", "booking". */
  noun: string;
  /** Key for checkDeleteAction, e.g. "bookings". Leave out when the record has nothing else to take with it. */
  check?: string;
  action: (id: string) => Promise<Result>;
  onClose: () => void;
  /** After a delete; the list refreshes when this is left out. */
  onDeleted?: () => void;
}) {
  const act = useCrmAction();
  const [checked, setChecked] = useState<{ id: string; result: DeleteCheck } | null>(null);
  const id = target?.id;
  useEffect(() => {
    if (!id || !check) return;
    let live = true;
    checkDeleteAction(check, id)
      .then((result) => { if (live) setChecked({ id, result }); })
      .catch(() => { if (live) setChecked({ id, result: { impact: null, blocked: null } }); });
    return () => { live = false; };
  }, [id, check]);
  const info = checked && checked.id === id ? checked.result : null;
  const loading = Boolean(check) && !info;
  const close = () => { act.setMsg(null); onClose(); };

  return (
    <Dialog open={target !== null} onOpenChange={(o) => { if (!o) close(); }}>
      {target && (info?.blocked ? (
        <DialogContent side="bottom" className="dialog-anim sm:max-w-md" title={`This ${noun} can't be deleted`} description={info.blocked}>
          <div className="flex justify-end pt-1">
            <DialogClose asChild><Button variant="outline" className="max-sm:w-full">OK</Button></DialogClose>
          </div>
        </DialogContent>
      ) : (
        <DialogContent side="bottom" className="dialog-anim sm:max-w-md" title={`Delete ${target.name}?`} description={`${target.description} It can't be undone.`}>
          <div className="space-y-4">
            {loading && <p className="text-sm text-muted" role="status">Checking what goes with it…</p>}
            {info?.impact && <Alert tone="warn">{info.impact}</Alert>}
            {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <DialogClose asChild><Button variant="ghost">Keep the {noun}</Button></DialogClose>
              <Button variant="danger" disabled={loading} loading={act.pending}
                onClick={() => act.run(() => action(target.id), "Deleted", () => { close(); if (onDeleted) onDeleted(); else act.router.refresh(); })}>
                Delete {noun}
              </Button>
            </div>
          </div>
        </DialogContent>
      ))}
    </Dialog>
  );
}
