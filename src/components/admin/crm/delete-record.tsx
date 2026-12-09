"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/misc";
import type { Result } from "@/modules/crm/server/common";
import { useCrmAction } from "./use-crm-form";

/**
 * Delete in a record's header, with the same pop-up as Delete lead: what goes with the record, then Keep or Delete.
 * `impact` names other records that go too ("Its 2 bookings are deleted too"), shown as a warning. When this person
 * can't delete the record (their own login, say), `blocked` says why and the pop-up offers nothing to press but OK.
 * `action` is a server action with the record's id bound to it.
 */
export function DeleteRecord({ noun, name, description, impact, blocked, action, doneHref }: {
  /** What one record is called, lower case: "vehicle", "vendor". */
  noun: string;
  name: string;
  description: string;
  impact?: string | null;
  blocked?: string | null;
  action: () => Promise<Result>;
  doneHref: string;
}) {
  const act = useCrmAction();
  return (
    <Dialog onOpenChange={(o) => { if (!o) act.setMsg(null); }}>
      <DialogTrigger asChild>
        <Button variant="danger-ghost" size="sm" className="h-10"><Trash2 aria-hidden /> Delete</Button>
      </DialogTrigger>
      {blocked ? (
        <DialogContent side="bottom" className="dialog-anim sm:max-w-md" title={`This ${noun} can't be deleted`} description={blocked}>
          <div className="flex justify-end pt-1">
            <DialogClose asChild><Button variant="outline" className="max-sm:w-full">OK</Button></DialogClose>
          </div>
        </DialogContent>
      ) : (
        <DialogContent side="bottom" className="dialog-anim sm:max-w-md" title={`Delete ${name}?`} description={`${description} It can't be undone.`}>
          <div className="space-y-4">
            {impact && <Alert tone="warn">{impact}</Alert>}
            {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <DialogClose asChild><Button variant="ghost">Keep the {noun}</Button></DialogClose>
              <Button variant="danger" loading={act.pending} onClick={() => act.run(action, `Deleted ${name}`, () => act.router.replace(doneHref))}>
                Delete {noun}
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
