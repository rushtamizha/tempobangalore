"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertCircle, CalendarClock, CheckCircle2, ChevronRight, ClipboardCheck, IndianRupee, MessageCircle, Phone, PhoneCall } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { setTaskDoneAction } from "@/modules/crm/actions/tasks";
import { whatsappLink } from "@/modules/crm/shared";

export type TaskItem = {
  id: string;
  href: string;
  title: string;
  detail: string;
  flag?: { text: string; tone: "red" | "amber" };
  /** Money still to collect, already formatted. */
  amount?: string;
  phone?: string | null;
  /** Opening line for the WhatsApp message. */
  message?: string;
  /** Set for staff tasks, which can be ticked off here. */
  taskId?: string;
};
export type TaskGroupKey = "confirm" | "follow" | "tasks" | "collect";
export type TaskGroup = { key: TaskGroupKey; label: string; count: number; href: string; empty: string; items: TaskItem[] };

const ICONS = { confirm: CalendarClock, follow: PhoneCall, tasks: ClipboardCheck, collect: IndianRupee } as const;

/**
 * "Tasks to complete" on the overview: one tile per kind of work with its count, and the list for the chosen
 * tile. Each row opens the record; guests can be called or messaged from the row, and staff tasks ticked off.
 */
export function TasksBoard({ groups, open }: { groups: TaskGroup[]; open: number }) {
  const [active, setActive] = useState<TaskGroupKey | undefined>(groups.find((g) => g.count > 0)?.key ?? groups[0]?.key);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const group = groups.find((g) => g.key === active) ?? groups[0];
  if (!group) return null;
  const items = group.items.filter((i) => !i.taskId || !ticked.has(i.taskId));

  const tick = (taskId: string) => {
    setError(null);
    setTicked((s) => new Set(s).add(taskId));
    start(async () => {
      const r = await setTaskDoneAction({ id: taskId, done: true });
      if (r.ok) return router.refresh();
      setTicked((s) => { const next = new Set(s); next.delete(taskId); return next; });
      setError(r.error ?? "Could not update the task.");
    });
  };

  return (
    <section aria-labelledby="tasks-h" className="overflow-hidden rounded-2xl border border-line/80 bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-line/80 px-4 py-3 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <h2 id="tasks-h" className="text-sm font-semibold text-ink sm:text-[15px]">Tasks to complete</h2>
          <p className="mt-0.5 text-xs text-muted">{open ? `${open} open` : "Nothing waiting"}</p>
        </div>
        <Link href="/admin/tasks" className="shrink-0 text-xs font-semibold text-brand-600 hover:text-brand-700">All tasks</Link>
      </header>

      <div role="tablist" aria-label="Kinds of work" className="grid grid-cols-2 gap-2 border-b border-line/80 p-3">
        {groups.map((g) => {
          const Icon = ICONS[g.key];
          const on = g.key === group.key;
          return (
            <button key={g.key} type="button" role="tab" aria-selected={on} aria-controls="tasks-list" onClick={() => setActive(g.key)}
              className={cn("flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                on ? "border-brand-600 bg-brand-50/60" : "border-line hover:border-ink/20 hover:bg-surface/60")}>
              <Icon className={cn("size-4 shrink-0", on ? "text-brand-600" : "text-muted")} aria-hidden />
              <span className={cn("min-w-0 flex-1 truncate text-xs", on ? "font-medium text-ink" : "text-muted")}>{g.label}</span>
              <span className={cn("text-base font-semibold tabular-nums", g.count ? "text-ink" : "text-muted/60")}>{g.count}</span>
            </button>
          );
        })}
      </div>

      <div id="tasks-list" role="tabpanel" aria-label={group.label}>
        {items.length ? (
          <ul className="divide-y divide-line/70">
            {items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                {i.taskId && (
                  <span className="pt-0.5">
                    <Checkbox checked={false} disabled={pending} aria-label={`Mark "${i.title}" done`} onCheckedChange={(c) => c && tick(i.taskId!)} />
                  </span>
                )}
                <Link href={i.href} className="group min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-sm font-medium text-ink group-hover:text-brand-700">
                    <span className="truncate">{i.title}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{i.detail}</span>
                  {(i.amount || i.flag) && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {i.amount && <span className="text-sm font-semibold text-amber-700 tabular-nums">{i.amount}</span>}
                      {i.flag && (
                        <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                          i.flag.tone === "red" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800")}>
                          <AlertCircle className="size-3" aria-hidden />{i.flag.text}
                        </span>
                      )}
                    </span>
                  )}
                </Link>
                {i.phone && (
                  <div className="flex shrink-0 gap-1.5">
                    <a href={`tel:${i.phone.replace(/\s/g, "")}`} aria-label={`Call ${i.title}`} title="Call"
                      className="grid size-8 place-items-center rounded-lg border border-line text-muted transition-colors hover:border-ink/20 hover:text-ink">
                      <Phone className="size-4" aria-hidden />
                    </a>
                    <a href={whatsappLink(i.phone, i.message ?? `Hi ${i.title}, `)} target="_blank" rel="noopener" aria-label={`WhatsApp ${i.title}`} title="WhatsApp"
                      className="grid size-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100">
                      <MessageCircle className="size-4" aria-hidden />
                    </a>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted sm:px-5">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />{group.empty}
          </p>
        )}
        {error && <p role="alert" className="px-4 pb-3 text-xs text-red-600 sm:px-5">{error}</p>}
        {group.count > items.length && items.length > 0 && (
          <Link href={group.href} className="flex items-center justify-center gap-1 border-t border-line/70 px-4 py-2.5 text-xs font-medium text-brand-600 transition-colors hover:bg-surface/60 hover:text-brand-700">
            View all {group.count}<ChevronRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}
