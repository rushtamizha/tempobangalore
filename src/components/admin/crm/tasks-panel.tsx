"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DateTimeField } from "../date-fields";
import { Alert, Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { saveTaskAction, setTaskDoneAction } from "@/modules/crm/actions/tasks";
import { TASK_KINDS, TASK_KIND_LABEL } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { FormRow, Panel } from "../ui";
import { useCrmAction, useCrmForm } from "./use-crm-form";

export interface TaskRow {
  id: string; title: string; kind: string; priority: string; status: string; due_at: string | null; assigned_to: string | null;
  link?: { href: string; label: string } | null;
}

const ME = "me";
const fmtDue = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Follow-ups and to-dos. Overdue tasks show in amber; done tasks drop to the bottom. */
export function TasksPanel({ tasks, staff, bookingId = null, enquiryId = null, title = "Tasks and follow-ups", showLinks = false }: {
  tasks: TaskRow[]; staff: { id: string; full_name: string }[]; bookingId?: string | null; enquiryId?: string | null; title?: string; showLinks?: boolean;
}) {
  const blank = { title: "", kind: enquiryId ? "follow_up" : "other", priority: "normal", dueAt: "", assignedTo: ME };
  const f = useCrmForm(blank, "task", false);
  const { run, msg, pending } = useCrmAction();
  const [open, setOpen] = useState(false);
  const staffName = new Map(staff.map((s) => [s.id, s.full_name]));
  const now = Date.now();
  const sorted = [...tasks].sort((a, b) => (a.status === b.status ? (a.due_at ?? "9").localeCompare(b.due_at ?? "9") : a.status === "open" ? -1 : 1));
  const add = () => f.save(() => saveTaskAction({
    id: null, title: f.v.title, notes: "", kind: f.v.kind, priority: f.v.priority, dueAt: f.v.dueAt,
    assignedTo: f.v.assignedTo === ME ? null : f.v.assignedTo, enquiryId, bookingId,
  }), "Task added", () => { f.reset(blank); setOpen(false); f.router.refresh(); });
  return (
    <Panel title={title} action={!open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add task</Button> : undefined}>
      {sorted.length > 0 ? (
        <ul className="divide-y divide-line text-sm">
          {sorted.map((t) => {
            const overdue = t.status === "open" && t.due_at && new Date(t.due_at).getTime() < now;
            return (
              <li key={t.id} className="flex items-start gap-3 py-2.5">
                <Checkbox checked={t.status === "done"} disabled={pending} aria-label={`Mark "${t.title}" ${t.status === "done" ? "not done" : "done"}`}
                  onCheckedChange={(c) => run(() => setTaskDoneAction({ id: t.id, done: c }), c ? "Task done" : "Task reopened")} />
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium [overflow-wrap:anywhere]", t.status === "done" && "text-muted line-through")}>
                    {t.title}{t.priority === "high" && t.status === "open" && <Badge tone="red" className="ml-2">Urgent</Badge>}
                  </p>
                  <p className={cn("text-xs", overdue ? "font-medium text-amber-700" : "text-muted")}>
                    {TASK_KIND_LABEL[t.kind]}{t.due_at ? ` · ${overdue ? "overdue since" : "due"} ${fmtDue(t.due_at)}` : ""}{t.assigned_to ? ` · ${staffName.get(t.assigned_to) ?? "Staff"}` : " · Owner"}
                    {showLinks && t.link && <> · <Link href={t.link.href} className="text-brand-700 hover:underline">{t.link.label}</Link></>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : !open && <p className="text-sm text-muted">No tasks.</p>}
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface/30 p-3">
          <FormRow label="What needs doing" htmlFor="task-title" required error={f.errors.title}>
            <Input id="task-title" value={f.v.title} maxLength={200} placeholder="Call back with the price" onChange={(e) => f.set({ title: e.target.value })} />
          </FormRow>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormRow label="Type" htmlFor="task-kind"><Select id="task-kind" size="sm" value={f.v.kind} onValueChange={(k) => f.set({ kind: k })} options={TASK_KINDS.map((k) => ({ value: k.value, label: k.label }))} /></FormRow>
            <FormRow label="Due" htmlFor="task-dueAt" error={f.errors.dueAt}><DateTimeField id="task-dueAt" title="Due" clearable value={f.v.dueAt} onChange={(dueAt) => f.set({ dueAt })} /></FormRow>
            <FormRow label="For" htmlFor="task-assignedTo">
              <Select id="task-assignedTo" size="sm" value={f.v.assignedTo} onValueChange={(a) => f.set({ assignedTo: a })} options={[{ value: ME, label: "Me" }, ...staff.map((s) => ({ value: s.id, label: s.full_name }))]} />
            </FormRow>
            <FormRow label="Priority" htmlFor="task-priority"><Select id="task-priority" size="sm" value={f.v.priority} onValueChange={(p) => f.set({ priority: p })} options={[{ value: "normal", label: "Normal" }, { value: "high", label: "Urgent" }]} /></FormRow>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={f.pending} onClick={add}>Add task</Button>
            <Button size="sm" variant="ghost" onClick={() => { setOpen(false); f.reset(blank); }}>Close</Button>
          </div>
          {f.msg && !f.msg.ok && <Alert tone="error">{f.msg.text}</Alert>}
        </div>
      )}
      {msg && !msg.ok && <Alert tone="error" className="mt-2">{msg.text}</Alert>}
    </Panel>
  );
}
