import Link from "next/link";
import { Download } from "lucide-react";
import { SimpleTable } from "@/components/admin/crm/simple-table";
import { PageTitle, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/modules/auth/guard";
import { monthRange } from "@/modules/crm/server/lists";
import { bookingProfit, reportSummary } from "@/modules/crm/server/reports";
import { BOOKING_STATUS_LABEL, SERVICE_LABEL, SOURCE_LABEL, rupees, type ServiceType } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reports" };

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-line/80 bg-white p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn("mt-1 text-xl font-bold tabular-nums sm:text-2xl", tone)}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Counts({ data, labels }: { data: Record<string, number>; labels: Record<string, string> }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="text-sm text-muted">Nothing in this range.</p>;
  return <dl className="space-y-1 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{labels[k] ?? k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl>;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin("finance");
  const sp = await searchParams;
  const { from, to } = monthRange(sp.from, sp.to);
  const [s, profit] = await Promise.all([reportSummary(from, to), bookingProfit(from, to)]);
  const done = profit.filter((p) => p.status === "completed" || p.status === "cancelled");
  const totalProfit = done.reduce((a, p) => a + p.profit, 0);
  const totalRevenue = done.reduce((a, p) => a + p.revenue, 0);
  const conversion = s.funnel.total ? Math.round((s.funnel.booked / s.funnel.total) * 100) : 0;
  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <PageTitle title="Reports" description={`${from} to ${to}. Test bookings are left out.`}
        actions={<Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><a href={`/api/admin/reports/profit?from=${from}&to=${to}`} download><Download aria-hidden /> Profit by booking (CSV)</a></Button>} />
      <form className="flex flex-wrap items-end gap-2 text-sm" action="/admin/reports">
        <label className="grid gap-1"><span className="text-xs font-medium text-muted">From</span><input type="date" name="from" defaultValue={from} className="h-10 rounded-xl border border-line bg-white px-3" /></label>
        <label className="grid gap-1"><span className="text-xs font-medium text-muted">To</span><input type="date" name="to" defaultValue={to} className="h-10 rounded-xl border border-line bg-white px-3" /></label>
        <button className="h-10 rounded-xl bg-brand-500 px-4 font-semibold text-white">Show</button>
      </form>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Invoiced, before GST" value={rupees(s.sales.taxable)} sub={`${s.sales.invoices} invoices, net of credit notes`} />
        <Stat label="GST on invoices" value={rupees(s.sales.gst)} sub={`CGST ${rupees(s.sales.cgst)} · SGST ${rupees(s.sales.sgst)} · IGST ${rupees(s.sales.igst)}`} />
        <Stat label="Money received" value={rupees(s.collections.received - s.collections.refunded)} sub={`Refunds ${rupees(s.collections.refunded)}`} />
        <Stat label="Profit on finished trips" value={rupees(totalProfit)} sub={totalRevenue ? `${Math.round((totalProfit / totalRevenue) * 100)}% of revenue` : "No finished trips"} tone={totalProfit < 0 ? "text-red-600" : "text-emerald-700"} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <Panel title="Enquiries">
          <dl className="space-y-1 text-sm">
            {([["Received", s.funnel.total], ["Got a quotation", s.funnel.quoted], ["Booked", s.funnel.booked], ["Lost", s.funnel.lost]] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-t border-line pt-1.5"><dt className="text-muted">Booked out of received</dt><dd className="font-bold">{conversion}%</dd></div>
          </dl>
        </Panel>
        <Panel title="Bookings by service"><Counts data={s.bookings.byService} labels={SERVICE_LABEL as Record<string, string>} /></Panel>
        <Panel title="Bookings by source"><Counts data={s.bookings.bySource} labels={SOURCE_LABEL} /></Panel>
        <Panel title="Bookings by status"><Counts data={s.bookings.byStatus} labels={BOOKING_STATUS_LABEL} /></Panel>
        <Panel title="Staff" description="Enquiries handled and bookings added in this range.">
          {s.staff.length ? <dl className="space-y-1 text-sm">{s.staff.map((x) => <div key={x.name} className="flex justify-between gap-3"><dt className="text-muted">{x.name}</dt><dd className="tabular-nums">{x.enquiries} enquiries · {x.bookings} bookings</dd></div>)}</dl> : <p className="text-sm text-muted">No staff logins yet.</p>}
        </Panel>
        <Panel title="Still to collect" description="All live bookings, any date.">
          {s.receivables.length ? (
            <ul className="space-y-1 text-sm">{s.receivables.slice(0, 12).map((r) => <li key={r.id} className="flex justify-between gap-3"><Link href={`/admin/bookings/${r.id}`} className="text-brand-700">{r.reference} · {r.guest_name}</Link><span className="font-semibold tabular-nums text-amber-700">{rupees(r.due)}</span></li>)}</ul>
          ) : <p className="text-sm text-muted">Nothing outstanding.</p>}
        </Panel>
      </div>

      <Panel title="Profit by booking" description="Trips that started in this range. Profit = revenue before GST − vendor cost − our own costs." bodyClassName="p-0 sm:p-0">
        <SimpleTable rows={profit} rowKey={(p) => p.id} rowHref={(p) => `/admin/bookings/${p.id}`} empty="No trips in this range."
          columns={[
            { label: "Booking", primary: true, render: (p) => p.reference },
            { label: "Trip date", render: (p) => p.date },
            { label: "Service", render: (p) => SERVICE_LABEL[p.service as ServiceType] ?? p.service },
            { label: "Status", render: (p) => BOOKING_STATUS_LABEL[p.status] },
            { label: "Revenue", align: "right", render: (p) => (p.invoiced ? rupees(p.revenue) : "Not invoiced") },
            { label: "Vendor", align: "right", render: (p) => rupees(p.vendorCost) },
            { label: "Own costs", align: "right", render: (p) => rupees(p.companyCost) },
            { label: "Profit", align: "right", render: (p) => <span className={p.profit < 0 ? "text-red-600" : ""}>{rupees(p.profit)}</span> },
          ]}
          footer={["Finished trips", "", "", "", rupees(totalRevenue), rupees(done.reduce((a, p) => a + p.vendorCost, 0)), rupees(done.reduce((a, p) => a + p.companyCost, 0)), rupees(totalProfit)]} />
      </Panel>
    </div>
  );
}
