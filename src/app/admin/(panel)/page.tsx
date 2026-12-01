import Link from "next/link";
import { ArrowUpRight, ExternalLink, MailWarning, Plus } from "lucide-react";
import { OverviewAnalytics } from "@/components/admin/crm/overview-analytics";
import { OverviewTasks, OwnerChecks } from "@/components/admin/crm/dashboard-crm";
import { PipelineBoard } from "@/components/admin/crm/pipeline-board";
import { Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { getDashboard } from "@/modules/bookings/admin-service";
import { parseRange } from "@/modules/crm/analytics-shared";
import { getAnalytics, getOverviewLists } from "@/modules/crm/server/analytics";
import { getPipeline } from "@/modules/crm/server/pipeline";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Overview: the numbers, the tasks, then every open enquiry, quotation and booking at its step of the 13-step workflow. */
export default async function Overview({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const admin = await requireAdmin();
  const range = parseRange((await searchParams).range);
  const money = can(admin.role, "billing");
  const [d, lists, metrics, stages] = await Promise.all([
    getDashboard(),
    getOverviewLists(),
    getAnalytics(range, money).catch((e) => {
      console.error("Overview analytics unavailable", e instanceof Error ? e.message : e);
      return null;
    }),
    getPipeline({ money, vendors: can(admin.role, "vendors"), finance: can(admin.role, "finance") }).catch((e) => {
      console.error("Overview workflow unavailable", e instanceof Error ? e.message : e);
      return null;
    }),
  ]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Branded welcome banner — same photo + dots treatment as the public page headers */}
      <section className="page-hero rounded-2xl">
        <div className="flex flex-wrap items-end justify-between gap-4 p-5 sm:p-7">
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}</p>
            <h1 className="text-xl font-bold tracking-tight sm:text-3xl">{greeting()} 👋</h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              {d.pending ? `${d.pending} booking${d.pending > 1 ? "s" : ""} waiting for confirmation.` : "You're all caught up on bookings."} {d.upcoming} upcoming trip{d.upcoming === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/" target="_blank" className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/20">
              <ExternalLink className="size-4" aria-hidden /> <span className="hidden sm:inline">View site</span>
            </Link>
            <Link href="/admin/pages/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#0b1220] hover:bg-white/90">
              <Plus className="size-4" aria-hidden /> Create
            </Link>
          </div>
        </div>
      </section>

      {d.failedEmails > 0 && (
        <Link href="/admin/email-logs?f_status=failed" className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 hover:bg-rose-100/70 sm:px-4 sm:text-sm">
          <MailWarning className="size-5 shrink-0" aria-hidden />
          <span><strong>{d.failedEmails} email{d.failedEmails > 1 ? "s" : ""} failed to send.</strong> Review and resend from Email Logs.</span>
          <ArrowUpRight className="ml-auto size-4" aria-hidden />
        </Link>
      )}

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          {metrics?.length ? <OverviewAnalytics metrics={metrics} range={range} /> : (
            <Panel title="Analytics"><p className="text-sm text-muted">The numbers could not load. Refresh the page to try again.</p></Panel>
          )}
        </div>
        <aside aria-label="Tasks" className="min-w-0 space-y-4 sm:space-y-6">
          <OverviewTasks role={admin.role} adminId={admin.id} pending={lists.pending} pendingCount={d.pending} />
          {can(admin.role, "system") && <OwnerChecks />}
        </aside>
      </div>

      {stages ? <PipelineBoard stages={stages} /> : (
        <Panel title="Work in progress"><p className="text-sm text-muted">The workflow could not load. Refresh the page to try again.</p></Panel>
      )}
    </div>
  );
}
