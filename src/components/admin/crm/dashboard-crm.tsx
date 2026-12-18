import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { can, type Role } from "@/modules/auth/permissions";
import { getSettings } from "@/modules/content/queries";
import { getBillingSettings } from "@/modules/crm/server/billing";
import { followUpsDue, listTasks } from "@/modules/crm/server/lists";
import { rupees } from "@/modules/crm/shared";
import { ownerNotifyEmail } from "@/modules/email/notify";
import { telegramChatCount } from "@/modules/telegram/settings";
import { Panel } from "../ui";
import { EnvVarChip, PurgeTestDataButton, TestEmailButton } from "./system-buttons";
import { TasksBoard, type TaskGroup } from "./tasks-board";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/** One go-live step: `fix` shows while it is open, `tool` stays available after it is done. */
type Step = { key: string; ok: boolean; label: string; hint: string; fix?: ReactNode; tool?: ReactNode };

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const looksPlaceholder = (s: string) => !s || /0{5}|example\.|sample|test@|xxxx/i.test(s);

/**
 * "Tasks to complete" on the overview: bookings to confirm, follow-ups and staff tasks due today and, for roles
 * that handle payments, trips with money still to collect.
 */
export async function OverviewTasks({ role, adminId, pending, pendingCount }: {
  role: Role; adminId: string | null; pending: any[]; pendingCount: number;
}) {
  try {
    const db = serviceClient();
    const endOfToday = new Date(new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10) + "T23:59:59+05:30").getTime();
    const [tasks, followUps] = await Promise.all([listTasks({ assignee: adminId, status: "open" }), followUpsDue()]);
    const dueTasks = tasks.filter((t) => t.due_at && new Date(t.due_at).getTime() <= endOfToday);
    const myFollowUps = followUps.filter((e) => e.assigned_to === adminId || (!e.assigned_to && !adminId) || role === "owner");

    let collect: any[] = [];
    if (can(role, "billing")) {
      const soon = new Date(Date.now() + 10 * 86_400_000).toISOString();
      const { data: live } = await db.from("bookings").select("id, reference, guest_name, guest_phone, start_at, status")
        .in("status", ["confirmed", "assigned", "in_progress", "completed"]).eq("is_test", false).lte("start_at", soon).order("start_at", { ascending: false }).limit(200);
      const ids = (live ?? []).map((b) => b.id);
      const { data: fin } = ids.length ? await db.from("booking_finance").select("booking_id, balance_due").in("booking_id", ids) : { data: [] };
      const due = new Map((fin ?? []).map((f) => [f.booking_id, Number(f.balance_due)]));
      collect = (live ?? []).map((b) => ({ ...b, due: due.get(b.id) ?? 0 })).filter((b) => b.due > 0.5);
    }

    const now = Date.now();
    const overdue = { text: "Overdue", tone: "amber" as const };
    const groups: TaskGroup[] = [
      {
        key: "confirm", label: "To confirm", count: pendingCount, href: "/admin/bookings?status=pending_confirmation", empty: "No bookings waiting for confirmation.",
        items: pending.map((b) => ({
          id: b.id, href: `/admin/bookings/${b.id}`, title: b.guest_name, detail: `Pickup ${when(b.start_at)} · ${b.reference}`,
          flag: new Date(b.start_at).getTime() < now ? { text: "Pickup date passed", tone: "red" as const } : undefined,
          phone: b.guest_phone, message: `Hi ${b.guest_name}, about your booking ${b.reference}: `,
        })),
      },
      {
        key: "follow", label: "Follow-ups", count: myFollowUps.length, href: "/admin/enquiries", empty: "No follow-ups due.",
        items: myFollowUps.slice(0, 5).map((e) => ({
          id: e.id, href: `/admin/enquiries/${e.id}`, title: e.lead?.full_name ?? "Customer", detail: `Follow up ${when(e.next_follow_up_at)}`,
          flag: new Date(e.next_follow_up_at).getTime() < now ? overdue : undefined, phone: e.lead?.phone ?? null,
          message: `Hi ${e.lead?.full_name ?? "there"}, about your trip enquiry: `,
        })),
      },
      {
        key: "tasks", label: "Due today", count: dueTasks.length, href: "/admin/tasks", empty: "Nothing due today.",
        items: dueTasks.slice(0, 5).map((t) => ({
          id: t.id, taskId: t.id, href: t.link?.href ?? "/admin/tasks", title: t.title,
          detail: `Due ${when(t.due_at)}${t.link ? ` · ${t.link.label}` : ""}`, flag: new Date(t.due_at).getTime() < now ? overdue : undefined,
        })),
      },
      ...(can(role, "billing") ? [{
        key: "collect" as const, label: "To collect", count: collect.length, href: "/admin/payments", empty: "Nothing to collect right now.",
        items: collect.slice(0, 5).map((b) => ({
          id: b.id, href: `/admin/bookings/${b.id}?tab=money`, title: b.guest_name, detail: `Pickup ${when(b.start_at)} · ${b.reference}`,
          amount: rupees(b.due), phone: b.guest_phone, message: `Hi ${b.guest_name}, about the balance for your booking ${b.reference}: `,
        })),
      }] : []),
    ];
    return <TasksBoard groups={groups} open={groups.reduce((sum, g) => sum + g.count, 0)} />;
  } catch (e) {
    console.error("Overview tasks unavailable", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function OwnerChecks() {
  const db = serviceClient();
  const [{ site }, billing, failed, tests, vendors, staff, telegramChats] = await Promise.all([
    getSettings(),
    getBillingSettings(),
    db.from("email_outbox").select("last_error, updated_at").in("status", ["failed", "dead"]).order("updated_at", { ascending: false }).limit(1),
    db.from("bookings").select("id", { count: "exact", head: true }).eq("is_test", true),
    db.from("vendors").select("id", { count: "exact", head: true }),
    db.from("staff_users").select("id", { count: "exact", head: true }).eq("is_active", true),
    telegramChatCount(),
  ]);
  const notify = ownerNotifyEmail();
  const lastError = failed.data?.[0]?.last_error ?? null;
  const testCount = tests.count ?? 0;
  const go = (href: string, text: string) => (
    <Link href={href} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/20 hover:bg-surface">
      {text}<ChevronRight className="size-3.5 text-muted" aria-hidden />
    </Link>
  );
  const steps: Step[] = [
    {
      key: "email", ok: Boolean(env.RESEND_API_KEY), label: "Email provider connected",
      hint: env.RESEND_API_KEY ? `Emails go out from ${env.EMAIL_FROM}.` : "Add this setting in your hosting dashboard, then send a test email.",
      fix: <EnvVarChip name="RESEND_API_KEY" />,
      tool: <div className="space-y-2"><TestEmailButton />{lastError && <p className="text-xs text-red-600 [overflow-wrap:anywhere]">Last failed email: {lastError}</p>}</div>,
    },
    {
      key: "alerts", ok: Boolean(notify), label: notify ? `New-booking alerts go to ${notify}` : "Email for new-booking alerts",
      hint: "Add this setting in your hosting dashboard.", fix: <EnvVarChip name="ADMIN_NOTIFY_EMAIL" />,
    },
    {
      key: "telegram", ok: telegramChats > 0, label: "Telegram alerts for new bookings",
      hint: "Get each new enquiry and booking request as a Telegram message on your phone.", fix: go("/admin/telegram", "Open Telegram alerts"),
    },
    {
      key: "contact", ok: !looksPlaceholder(site.phone) && !looksPlaceholder(site.email), label: "Real phone and email on the website",
      hint: "The website still shows a placeholder phone or email.", fix: go("/admin/settings", "Open Settings"),
    },
    {
      key: "billing", ok: billing.legalName !== site.name || Boolean(billing.gstin) || billing.address.length > 10, label: "Billing details filled in",
      hint: "Business name, GSTIN and address printed on invoices.", fix: go("/admin/billing", "Open Billing details"),
    },
    {
      key: "tax", ok: billing.taxConfirmed, label: "GST rate and SAC checked by the accountant",
      hint: "Switch it on in Billing details after your accountant checks them.", fix: go("/admin/billing", "Open Billing details"),
    },
    {
      key: "bank", ok: Boolean(billing.bank.upiId || billing.bank.accountNumber), label: "Bank or UPI details for invoices",
      hint: "Printed on invoices so customers can pay the balance.", fix: go("/admin/billing", "Open Billing details"),
    },
    { key: "vendors", ok: (vendors.count ?? 0) > 0, label: "Vendors added", hint: "The vendors you hire vehicles from, with their rates.", fix: go("/admin/vendors/new", "Add a vendor") },
    { key: "staff", ok: (staff.count ?? 0) > 0, label: "Staff logins created", hint: "Separate logins for sales and accounts staff.", fix: go("/admin/staff/new", "Add a staff login") },
    {
      key: "tests", ok: testCount === 0, label: "Test bookings removed",
      hint: `${testCount} test booking${testCount === 1 ? "" : "s"} still in the system.`, fix: <PurgeTestDataButton count={testCount} />,
    },
  ];
  const done = steps.filter((st) => st.ok);
  const todo = steps.filter((st) => !st.ok);
  const pct = Math.round((done.length / steps.length) * 100);
  return (
    <Panel title="Go-live checklist" description="Only the owner sees this."
      action={<span className="text-sm font-semibold text-ink tabular-nums">{done.length}/{steps.length}</span>} bodyClassName="p-0 sm:p-0">
      <div className="px-4 pt-4 sm:px-5">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>{todo.length ? `${todo.length} step${todo.length === 1 ? "" : "s"} left` : "All steps done"}</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label="Go-live progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {todo.length > 0 ? (
        <ol className="mt-4 divide-y divide-line border-t border-line">
          {todo.map((st, i) => (
            <li key={st.key} className="flex gap-3 px-4 py-3.5 sm:px-5">
              <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-amber-400 text-[11px] font-medium text-amber-700 tabular-nums" aria-hidden>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{st.label}</p>
                <p className="mt-0.5 text-xs text-muted">{st.hint}</p>
                {(st.fix || st.tool) && <div className="mt-2.5 space-y-2">{st.fix}{st.tool}</div>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 flex items-center gap-2 border-t border-line px-4 py-4 text-sm text-ink sm:px-5">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />Everything is set up.
        </p>
      )}
      {done.length > 0 && (
        <details className="group border-t border-line">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-xs font-medium text-muted hover:text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />Done ({done.length})
          </summary>
          <ul className="space-y-3 px-4 pb-4 sm:px-5">
            {done.map((st) => (
              <li key={st.key} className="flex items-start gap-2.5 text-sm text-ink/70">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Done" />
                <div className="min-w-0 flex-1">{st.label}{st.tool && <div className="mt-2">{st.tool}</div>}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}
