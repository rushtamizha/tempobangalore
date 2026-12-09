"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight, Check, ClipboardCheck, ExternalLink, FileText, IndianRupee, ListTodo, MessageCircle, Phone, PhoneCall, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/admin/confirm";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { DateTimeField } from "../date-fields";
import { Alert, Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { deleteTaskAction, saveTaskAction, setTaskDoneAction } from "@/modules/crm/actions/tasks";
import { TASK_KINDS, whatsappLink } from "@/modules/crm/shared";
import { FormRow } from "../ui";
import { ContactButtons, RowFlag, SheetContact } from "./list-bits";
import { useCrmForm } from "./use-crm-form";

export type TaskListRow = {
  id: string; title: string; kind: string; kindLabel: string; urgent: boolean; done: boolean;
  due: string | null; overdue: boolean; assignee: string; link: { href: string; label: string } | null;
  notes: string | null; created: string; completed: string | null; completedBy: string | null;
};

export type FollowUpRow = {
  id: string; href: string; name: string; phone: string | null; status: string; stage: string;
  when: string; overdue: boolean; trip: string | null;
};

const KIND_ICON: Record<string, typeof ListTodo> = { follow_up: PhoneCall, call: Phone, payment: IndianRupee, document: FileText, other: ClipboardCheck };

function KindIcon({ kind, size = "md" }: { kind: string; size?: "md" | "lg" }) {
  const Icon = KIND_ICON[kind] ?? ListTodo;
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700", size === "lg" ? "size-12 [&_svg]:size-5" : "size-9 [&_svg]:size-4")}>
      <Icon />
    </span>
  );
}

function Due({ t }: { t: TaskListRow }) {
  if (!t.due) return <span className="text-muted">No due date</span>;
  return <span className={t.overdue ? "font-medium text-amber-700" : "text-ink/85"}>{t.due}</span>;
}

/* ---------- Tasks ---------- */

/** Tick, task, due, for, linked to, menu. */
const TASK_COLS = "grid-cols-[2rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_2.5rem]";

/**
 * Tasks as rows. The box ticks a task off (or back on) right away; the row opens a quick view with the
 * details and the record it belongs to.
 */
export function TasksList({ rows }: { rows: TaskListRow[] }) {
  const [open, setOpen] = useState<TaskListRow | null>(null);
  const [moved, setMoved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const shown = rows.filter((t) => !moved.has(t.id));

  const toggle = (t: TaskListRow) => {
    setError(null);
    setMoved((s) => new Set(s).add(t.id));
    setOpen(null);
    start(async () => {
      const r = await setTaskDoneAction({ id: t.id, done: !t.done });
      if (r.ok) return router.refresh();
      setMoved((s) => { const next = new Set(s); next.delete(t.id); return next; });
      setError(r.error ?? "Could not update the task.");
    });
  };
  const ask = useConfirm();
  const remove = async (t: TaskListRow) => {
    setOpen(null);
    if (!(await ask({ title: `Delete "${t.title}"?`, description: "The task is removed for good. It can't be undone.", confirmLabel: "Delete task", danger: true }))) return;
    setError(null);
    setMoved((s) => new Set(s).add(t.id));
    start(async () => {
      const r = await deleteTaskAction(t.id);
      if (r.ok) return router.refresh();
      setMoved((s) => { const next = new Set(s); next.delete(t.id); return next; });
      setError(r.error ?? "Could not delete the task.");
    });
  };
  const menu = (t: TaskListRow): MenuItem[] => [
    t.done ? { label: "Reopen task", onSelect: () => toggle(t), icon: <RotateCcw /> } : { label: "Mark done", onSelect: () => toggle(t), icon: <Check /> },
    ...(t.link ? [{ label: t.link.label, href: t.link.href, icon: <ExternalLink /> }] : []),
    { label: "Delete task", onSelect: () => void remove(t), tone: "danger", icon: <Trash2 /> },
  ];
  const tick = (t: TaskListRow) => (
    <Checkbox checked={t.done} disabled={pending} aria-label={t.done ? `Reopen "${t.title}"` : `Mark "${t.title}" done`} onCheckedChange={() => toggle(t)} />
  );
  const title = (t: TaskListRow, className: string) => (
    <button type="button" onClick={() => setOpen(t)} className={cn("block max-w-full truncate text-left font-medium after:absolute after:inset-0", t.done ? "text-muted line-through" : "text-ink", className)}>{t.title}</button>
  );

  return (
    <>
      {error && <p role="alert" className="border-b border-line bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}
      {!shown.length && <p className="px-4 py-6 text-sm text-muted sm:px-5">All done here.</p>}

      {/* Phones: one card per task. */}
      <ul className="divide-y divide-line md:hidden">
        {shown.map((t) => (
          <li key={t.id} className="relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface">
            <span className="relative z-10 pt-0.5">{tick(t)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                {title(t, "min-w-0 text-sm")}
                {t.urgent && !t.done && <Badge tone="red" className="shrink-0">Urgent</Badge>}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted">{t.kindLabel} · {t.assignee}{t.link ? ` · ${t.link.label}` : ""}</p>
              <p className="mt-1 text-xs"><Due t={t} /></p>
              {t.overdue && <RowFlag tone="amber">Overdue</RowFlag>}
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header. */}
      {shown.length > 0 && (
        <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
          <div className="min-w-[820px]">
            <ListHead cols={TASK_COLS}>
              <span /><span>Task</span><span>Due</span><span>For</span><span>Linked to</span><span />
            </ListHead>
            <ul>
              {shown.map((t) => (
                <li key={t.id} className={`relative grid ${TASK_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                  <span className="relative z-10">{tick(t)}</span>
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      {title(t, "min-w-0")}
                      {t.urgent && !t.done && <Badge tone="red" className="shrink-0">Urgent</Badge>}
                    </div>
                    <span className="block text-xs text-muted">{t.kindLabel}</span>
                  </div>
                  <div className="min-w-0"><Due t={t} />{t.overdue && <RowFlag tone="amber">Overdue</RowFlag>}</div>
                  <div className="flex min-w-0 items-center gap-2"><Avatar name={t.assignee} size="sm" /><span className="truncate text-ink/85">{t.assignee}</span></div>
                  <div className="min-w-0">
                    {t.link
                      ? <Link href={t.link.href} className="relative z-10 block truncate text-brand-700 hover:underline">{t.link.label}</Link>
                      : <span className="text-muted">Not linked</span>}
                  </div>
                  <div className="relative z-10 flex justify-end"><RowMenu items={menu(t)} label={`More for ${t.title}`} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <Sheet open={Boolean(open)} onDelete={open ? () => void remove(open) : undefined} deleteLabel="Delete this task" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.title ?? ""} header={open ? <KindIcon kind={open.kind} size="lg" /> : undefined}
        subtitle={open ? (
          <span className="flex flex-wrap items-center gap-2">
            <span>{open.kindLabel}</span>
            {open.done ? <Badge tone="green">Done</Badge> : <Badge tone="amber">To do</Badge>}
            {open.urgent && !open.done && <Badge tone="red">Urgent</Badge>}
          </span>
        ) : undefined}
        footer={open ? (
          <>
            {open.done
              ? <Button variant="outline" className="flex-1" loading={pending} onClick={() => toggle(open)}><RotateCcw aria-hidden /> Reopen task</Button>
              : <Button variant="success" className="flex-1" loading={pending} onClick={() => toggle(open)}><Check aria-hidden /> Mark done</Button>}
            {open.link
              ? <Button asChild variant="outline"><Link href={open.link.href}>Open record <ArrowRight aria-hidden /></Link></Button>
              : <Button variant="outline" onClick={() => setOpen(null)}>Close</Button>}
          </>
        ) : undefined}>
        {open && (
          <>
            {open.overdue && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">This was due {open.due}.</p>}
            <SheetSection title="Task" rows={[
              { label: "Due", value: <Due t={open} /> },
              { label: "For", value: open.assignee },
              { label: "Priority", value: open.urgent ? "Urgent" : "Normal" },
              { label: "Linked to", value: open.link ? <Link href={open.link.href} className="font-medium text-brand-700 hover:underline">{open.link.label}</Link> : null },
            ]} />
            {open.notes && (
              <section className="mb-5">
                <h3 className="mb-2 text-xs font-medium text-muted">Notes</h3>
                <p className="rounded-xl border border-line px-3.5 py-2.5 text-sm whitespace-pre-line text-ink">{open.notes}</p>
              </section>
            )}
            <SheetSection title="Record" rows={[
              { label: "Added", value: open.created },
              { label: "Done", value: open.completed ? `${open.completed}${open.completedBy ? ` by ${open.completedBy}` : ""}` : null },
            ]} />
          </>
        )}
      </Sheet>
    </>
  );
}

/* ---------- Add a task ---------- */

const ME = "me";

/** The page's "Add task" button and the form it opens on the right. */
export function AddTaskButton({ staff }: { staff: { id: string; full_name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" className="h-10" onClick={() => setOpen(true)}><Plus aria-hidden /> Add task</Button>
      {open && <NewTaskSheet staff={staff} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewTaskSheet({ staff, onClose }: { staff: { id: string; full_name: string }[]; onClose: () => void }) {
  const blank = { title: "", kind: "other", priority: "normal", dueAt: "", assignedTo: ME, notes: "" };
  const f = useCrmForm(blank, "task", false);
  const save = () => f.save(() => saveTaskAction({
    id: null, title: f.v.title, notes: f.v.notes, kind: f.v.kind, priority: f.v.priority, dueAt: f.v.dueAt,
    assignedTo: f.v.assignedTo === ME ? null : f.v.assignedTo, enquiryId: null, bookingId: null,
  }), "Task added", () => { f.router.refresh(); onClose(); });

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title="Add a task" subtitle="Tasks for a booking or an enquiry can also be added on that page."
      footer={(
        <>
          <Button className="flex-1" loading={f.pending} onClick={save}>Add task</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </>
      )}>
      <div className="grid grid-cols-1 gap-4">
        <FormRow label="What needs doing" htmlFor="task-title" required error={f.errors.title}>
          <Input id="task-title" value={f.v.title} maxLength={200} placeholder="Call back with the price" onChange={(e) => f.set({ title: e.target.value })} />
        </FormRow>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormRow label="Type" htmlFor="task-kind"><Select id="task-kind" size="sm" value={f.v.kind} onValueChange={(k) => f.set({ kind: k })} options={TASK_KINDS.map((k) => ({ value: k.value, label: k.label }))} /></FormRow>
          <FormRow label="Due" htmlFor="task-dueAt" error={f.errors.dueAt}><DateTimeField id="task-dueAt" title="Due" clearable value={f.v.dueAt} onChange={(dueAt) => f.set({ dueAt })} /></FormRow>
          <FormRow label="For" htmlFor="task-assignedTo">
            <Select id="task-assignedTo" size="sm" value={f.v.assignedTo} onValueChange={(a) => f.set({ assignedTo: a })} options={[{ value: ME, label: "Me" }, ...staff.map((s) => ({ value: s.id, label: s.full_name }))]} />
          </FormRow>
          <FormRow label="Priority" htmlFor="task-priority"><Select id="task-priority" size="sm" value={f.v.priority} onValueChange={(p) => f.set({ priority: p })} options={[{ value: "normal", label: "Normal" }, { value: "high", label: "Urgent" }]} /></FormRow>
        </div>
        <FormRow label="Notes" htmlFor="task-notes" error={f.errors.notes}>
          <Textarea id="task-notes" rows={3} value={f.v.notes} maxLength={1000} onChange={(e) => f.set({ notes: e.target.value })} />
        </FormRow>
        {f.msg && !f.msg.ok && <Alert tone="error">{f.msg.text}</Alert>}
      </div>
    </Sheet>
  );
}

/* ---------- Enquiry follow-ups ---------- */

/** Guest, stage, follow up, trip, actions. */
const FOLLOW_COLS = "grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.1fr)_6.5rem]";
const followMessage = (r: FollowUpRow) => `Hi ${r.name}, thank you for your enquiry. `;

/** Enquiries whose follow-up time has come; a row opens a quick view with Call, WhatsApp and the enquiry. */
export function FollowUpsList({ rows }: { rows: FollowUpRow[] }) {
  const [open, setOpen] = useState<FollowUpRow | null>(null);
  const menu = (r: FollowUpRow): MenuItem[] => [
    { label: "Open enquiry", href: r.href, icon: <ExternalLink /> },
    { label: "Make quotation", href: `/admin/quotations/new?enquiry=${r.id}`, icon: <FileText /> },
    ...(r.phone ? [
      { label: "Call", href: `tel:${r.phone.replace(/\s/g, "")}`, icon: <Phone /> },
      { label: "WhatsApp", href: whatsappLink(r.phone, followMessage(r)), external: true, icon: <MessageCircle /> },
    ] : []),
  ];
  const When = ({ r }: { r: FollowUpRow }) => <span className={r.overdue ? "font-medium text-amber-700" : "text-ink/85"}>{r.when}</span>;

  return (
    <>
      {/* Phones: one card per enquiry. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <Badge tone={statusTone(r.status)}>{r.stage}</Badge>
                </div>
                <span className="block text-xs text-muted tabular-nums">{r.phone}</span>
                {r.trip && <p className="mt-1.5 truncate text-xs text-muted">{r.trip}</p>}
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-xs"><span className="text-muted">Follow up </span><When r={r} /></p>
                  <ContactButtons name={r.name} phone={r.phone} message={followMessage(r)} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[760px]">
          <ListHead cols={FOLLOW_COLS}>
            <span>Guest</span><span>Stage</span><span>Follow up</span><span>Trip</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${FOLLOW_COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block text-xs text-muted tabular-nums">{r.phone}</span>
                  </div>
                </div>
                <div><Badge tone={statusTone(r.status)}>{r.stage}</Badge></div>
                <div className="min-w-0"><When r={r} />{r.overdue && <RowFlag tone="amber">Overdue</RowFlag>}</div>
                <div className="min-w-0 truncate text-ink/85">{r.trip ?? <span className="text-muted">—</span>}</div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={followMessage(r)} />
                  <RowMenu items={menu(r)} label={`More for ${r.name}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="tabular-nums">{open.phone}</span><Badge tone={statusTone(open.status)}>{open.stage}</Badge></span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.href}>Open enquiry <ArrowRight aria-hidden /></Link></Button>
            <Button asChild variant="secondary"><Link href={`/admin/quotations/new?enquiry=${open.id}`}>Make quotation</Link></Button>
          </>
        ) : undefined}>
        {open && (
          <>
            {open.phone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.phone} message={followMessage(open)} /></div>}
            {open.overdue && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">The follow-up time has passed.</p>}
            <SheetSection title="Follow-up" rows={[
              { label: "Follow up", value: <When r={open} /> },
              { label: "Stage", value: open.stage },
              { label: "Trip", value: open.trip },
            ]} />
          </>
        )}
      </Sheet>
    </>
  );
}
