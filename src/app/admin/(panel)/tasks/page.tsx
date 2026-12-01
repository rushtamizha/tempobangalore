import { CheckCircle2, ListTodo } from "lucide-react";
import { EmptyState, whenLabel } from "@/components/admin/crm/list-bits";
import { AddTaskButton, FollowUpsList, TasksList, type FollowUpRow, type TaskListRow } from "@/components/admin/crm/tasks-list";
import { SegmentedTabs } from "@/components/admin/list-ui";
import { PageTitle, Panel } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { followUpsDue, getStaffOptions, listTasks, taskCounts } from "@/modules/crm/server/lists";
import { ENQUIRY_STATUS_LABEL, SERVICE_LABEL, TASK_KIND_LABEL, type ServiceType } from "@/modules/crm/shared";

export const metadata = { title: "Tasks" };

/**
 * Tasks and enquiry follow-ups: To do / Done and Mine / Everyone's tabs, follow-ups that are due,
 * then the tasks. Rows open a quick view on the right; the box ticks a task off.
 */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ who?: string; status?: string }> }) {
  const admin = await requireAdmin("crm");
  const sp = await searchParams;
  const who = sp.who === "all" ? "all" : "me";
  const status = sp.status === "done" ? "done" : "open";
  const assignee = who === "all" ? "all" : admin.id;
  const [tasks, counts, followUps, staff] = await Promise.all([listTasks({ assignee, status }), taskCounts(assignee), followUpsDue(), getStaffOptions()]);
  const mine = followUps.filter((e) => who === "all" || e.assigned_to === admin.id || (!e.assigned_to && !admin.id));
  const staffName = new Map(staff.map((s) => [s.id, s.full_name]));
  const now = Date.now();
  const qs = (o: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][]);
    return `/admin/tasks${q.size ? `?${q}` : ""}`;
  };

  const rows: TaskListRow[] = tasks.map((t) => ({
    id: t.id, title: t.title, kind: t.kind, kindLabel: TASK_KIND_LABEL[t.kind] ?? t.kind, urgent: t.priority === "high", done: t.status === "done",
    due: t.due_at ? whenLabel(t.due_at) : null, overdue: t.status === "open" && Boolean(t.due_at) && new Date(t.due_at).getTime() < now,
    assignee: t.assigned_to ? (t.assigned_to === admin.id ? "Me" : staffName.get(t.assigned_to) ?? "Staff") : admin.id ? "Owner" : "Me",
    link: t.link ?? null, notes: t.notes ?? null, created: formatDateTime(t.created_at),
    completed: t.completed_at ? formatDateTime(t.completed_at) : null, completedBy: t.completed_by ?? null,
  }));
  const followRows: FollowUpRow[] = mine.map((e) => ({
    id: e.id, href: `/admin/enquiries/${e.id}`, name: e.lead?.full_name ?? "Customer", phone: e.lead?.phone ?? null,
    status: e.status, stage: ENQUIRY_STATUS_LABEL[e.status] ?? e.status, when: whenLabel(e.next_follow_up_at),
    overdue: new Date(e.next_follow_up_at).getTime() < now,
    trip: e.trip_type ? TRIP_LABELS[e.trip_type as TripType] ?? null : e.service_type ? SERVICE_LABEL[e.service_type as ServiceType] ?? null : null,
  }));
  const overdue = followRows.filter((r) => r.overdue).length;

  return (
    <div className="max-w-5xl space-y-4 sm:space-y-6">
      <PageTitle title="Tasks and follow-ups" description="Calls to return, payments to collect and documents to send." actions={<AddTaskButton staff={staff} />} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs label="Status" items={[
          { href: qs({ status: undefined }), label: "To do", count: counts.open, active: status === "open" },
          { href: qs({ status: "done" }), label: "Done", count: counts.done, active: status === "done" },
        ]} />
        <SegmentedTabs label="Whose tasks" items={[
          { href: qs({ who: undefined }), label: "Mine", active: who === "me" },
          { href: qs({ who: "all" }), label: "Everyone's", active: who === "all" },
        ]} />
      </div>

      {status === "open" && (
        <Panel title="Enquiry follow-ups due" description="Open enquiries whose follow-up time has passed or comes in the next 24 hours."
          action={followRows.length ? <span className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${overdue ? "bg-amber-50 text-amber-800" : "bg-surface text-ink/70"}`}>{overdue ? `${overdue} overdue` : `${followRows.length} due`}</span> : undefined}
          bodyClassName="p-0 sm:p-0">
          {followRows.length
            ? <FollowUpsList rows={followRows} />
            : <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted sm:px-5"><CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />No follow-ups due.</p>}
        </Panel>
      )}

      <Panel title={status === "open" ? "To do" : "Done"} description={status === "open" ? "Tick a task when it's done. Overdue ones show in amber." : "Untick a task to move it back to To do."} bodyClassName="p-0 sm:p-0">
        {rows.length
          ? <TasksList rows={rows} />
          : <EmptyState icon={<ListTodo />} title={status === "open" ? "Nothing to do" : "No finished tasks yet"}
              text={status === "open" ? "Add a task above, or from a booking or an enquiry." : "Tasks you tick off appear here."} />}
      </Panel>
    </div>
  );
}
