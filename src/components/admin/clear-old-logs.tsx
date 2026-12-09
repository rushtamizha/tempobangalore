"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/misc";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { clearOldLogs } from "@/modules/admin/actions";

/** On Email logs and Audit logs (owner only): delete entries older than three months to free space. */
export function ClearOldLogs({ resourceKey }: { resourceKey: "email-logs" | "audit-logs" }) {
  const { pending, start, refresh } = useTransitionRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = () => start(async () => {
    const r = await clearOldLogs(resourceKey);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: true, text: r.removed ? `Deleted ${r.removed} ${r.removed === 1 ? "entry" : "entries"}.` : "Nothing was older than 3 months." });
    refresh();
  });
  return (
    <Dialog onOpenChange={(o) => { if (!o) setMsg(null); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-10 bg-white"><Trash2 aria-hidden /> Clear old entries</Button>
      </DialogTrigger>
      <DialogContent side="bottom" className="dialog-anim sm:max-w-md" title="Delete entries older than 3 months?"
        description={resourceKey === "email-logs"
          ? "Sent and failed emails from before then leave Email Logs, which frees space in the database. Emails still waiting to go out stay. It can't be undone."
          : "Changes made before then leave Audit Logs, which frees space in the database. The clear-out itself is noted in Audit Logs. It can't be undone."}>
        <div className="space-y-4">
          {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            {msg?.ok ? (
              <DialogClose asChild><Button>Done</Button></DialogClose>
            ) : (
              <>
                <DialogClose asChild><Button variant="ghost">Keep them</Button></DialogClose>
                <Button variant="danger" loading={pending} onClick={run}>Delete old entries</Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
