import Link from "next/link";
import { ArrowUpRight, ExternalLink, MailWarning, Plus } from "lucide-react";
import { OverviewAnalytics } from "@/components/admin/crm/overview-analytics";
import { OverviewTasks, OwnerChecks } from "@/components/admin/crm/dashboard-crm";
import { PageTitle, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { getDashboard } from "@/modules/bookings/admin-service";
import { parseRange } from "@/modules/crm/analytics-shared";
import { getAnalytics, getOverviewLists } from "@/modules/crm/server/analytics";

/** Overview: the numbers and the tasks. The work itself runs from each booking, step by step. */
export default async function Overview({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const admin = await requireAdmin();
  const range = parseRange((await searchParams).range);
  const money = can(admin.role, "billing");
  const [d, lists, metrics] = await Promise.all([
    getDashboard(),
    getOverviewLists(),
    getAnalytics(range, money).catch((e) => {
      console.error("Overview analytics unavailable", e instanceof Error ? e.message : e);
      return null;
    }),
  ]);

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Overview"
        description={[
          new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }),
          d.pending ? `${d.pending} booking${d.pending > 1 ? "s" : ""} waiting for confirmation` : "No bookings waiting for confirmation",
          `${d.upcoming} upcoming trip${d.upcoming === 1 ? "" : "s"}`,
        ].join(" · ")}
        actions={<>
          <Button asChild variant="outline" size="sm" className="h-10 bg-white"><Link href="/" target="_blank"><ExternalLink aria-hidden /> <span className="hidden sm:inline">View site</span></Link></Button>
          <Button asChild size="sm" className="h-10"><Link href="/admin/blog/new"><Plus aria-hidden /> New post</Link></Button>
        </>}
      />

      {d.failedEmails > 0 && (
        <Link href="/admin/email-logs?f_status=failed" className="flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-800 transition-colors hover:bg-red-100/60 sm:text-sm">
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
    </div>
  );
}
