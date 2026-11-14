import Link from "next/link";
import {
  ArrowUpRight, CalendarCheck, CalendarClock, ClipboardList, ExternalLink, FileText, Inbox, MailWarning, Plus, Route, Users,
} from "lucide-react";
import { EmptyState, Panel, PanelLink, StatCard, type Tone } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { cn, formatDateTime } from "@/lib/utils";
import { BOOKING_STATUS_LABEL, getDashboard } from "@/modules/bookings/admin-service";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";

const STATUS_COLOR: Record<string, string> = {
  pending_confirmation: "bg-amber-400", confirmed: "bg-brand-500", assigned: "bg-violet-500",
  completed: "bg-emerald-500", cancelled: "bg-slate-300", declined: "bg-rose-400",
};

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Dual bar chart (enquiries vs bookings per day), pure SVG so it renders on the server. */
function TrendChart({ days, a, b }: { days: string[]; a: number[]; b: number[] }) {
  const max = Math.max(4, ...a, ...b);
  const W = 640, H = 180, pad = 24, slot = (W - pad) / days.length, bw = Math.min(14, slot / 3);
  const y = (v: number) => H - 22 - (v / max) * (H - 40);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full" role="img" aria-label="Enquiries and bookings over the last 14 days">
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={pad} x2={W} y1={y(max * t)} y2={y(max * t)} stroke="currentColor" className="text-line" strokeDasharray={t ? "3 4" : undefined} />
          <text x={0} y={y(max * t) + 4} className="fill-muted text-[10px]">{Math.round(max * t)}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = pad + i * slot + slot / 2;
        return (
          <g key={d}>
            <rect x={x - bw - 1} y={y(a[i]!)} width={bw} height={H - 22 - y(a[i]!)} rx={3} className="fill-brand-500"><title>{`${d}: ${a[i]} enquiries`}</title></rect>
            <rect x={x + 1} y={y(b[i]!)} width={bw} height={H - 22 - y(b[i]!)} rx={3} className="fill-emerald-400"><title>{`${d}: ${b[i]} bookings`}</title></rect>
            {i % 2 === 0 && <text x={x} y={H - 6} textAnchor="middle" className="fill-muted text-[10px]">{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default async function Overview() {
  const d = await getDashboard();
  const total14 = d.series.enquiries.reduce((s, n) => s + n, 0);
  const booked14 = d.series.bookings.reduce((s, n) => s + n, 0);
  const conversion = total14 ? Math.round((booked14 / total14) * 100) : 0;
  const statusTotal = Object.values(d.statusCounts).reduce((s, n) => s + n, 0);

  const kpis: { label: string; sub: string; value: number; href: string; icon: typeof Inbox; tone: Tone; alert?: boolean }[] = [
    { label: "New enquiries", sub: "Last 24 hours", value: d.enq24, href: "/admin/enquiries", icon: Inbox, tone: "brand" },
    { label: "This week", sub: "Enquiries, last 7 days", value: d.enq7, href: "/admin/enquiries", icon: ClipboardList, tone: "violet" },
    { label: "Awaiting confirmation", sub: d.pending ? "Needs your action" : "All caught up", value: d.pending, href: "/admin/bookings?status=pending_confirmation", icon: CalendarClock, tone: "amber", alert: d.pending > 0 },
    { label: "Upcoming trips", sub: "Confirmed & assigned", value: d.upcoming, href: "/admin/bookings?status=confirmed", icon: CalendarCheck, tone: "emerald" },
  ];
  const quick = [
    { href: "/admin/bookings", label: "Manage bookings", icon: CalendarCheck },
    { href: "/admin/fare-rules/new", label: "Add fare rule", icon: Route },
    { href: "/admin/pages/new", label: "New SEO page", icon: FileText },
    { href: "/admin/customers", label: "Customers", icon: Users },
  ];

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
            <Link href="/admin/pages/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[#0b1220] shadow-sm hover:bg-white/90">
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {kpis.map((k) => <StatCard key={k.label} {...k} />)}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel
          title="Enquiries & bookings"
          action={
            <div className="flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand-500" />Enquiries</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-400" />Bookings</span>
            </div>
          }
        >
          <div className="mb-2 grid grid-cols-3 gap-3 sm:flex sm:flex-wrap sm:gap-8">
            <div><p className="text-xs text-muted">Enquiries · 14 days</p><p className="text-lg font-bold tabular-nums sm:text-xl">{total14}</p></div>
            <div><p className="text-xs text-muted">Booking requests</p><p className="text-lg font-bold tabular-nums sm:text-xl">{booked14}</p></div>
            <div><p className="text-xs text-muted">Conversion</p><p className="text-lg font-bold tabular-nums sm:text-xl">{conversion}%</p></div>
          </div>
          <TrendChart days={d.series.days} a={d.series.enquiries} b={d.series.bookings} />
        </Panel>

        <Panel title="Booking status" action={<PanelLink href="/admin/bookings">View all</PanelLink>}>
          {statusTotal ? (
            <>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-surface">
                {Object.entries(BOOKING_STATUS_LABEL).map(([k]) => d.statusCounts[k] ? <span key={k} className={STATUS_COLOR[k]} style={{ width: `${(d.statusCounts[k]! / statusTotal) * 100}%` }} /> : null)}
              </div>
              <ul className="mt-5 space-y-3 text-sm">
                {Object.entries(BOOKING_STATUS_LABEL).map(([k, label]) => (
                  <li key={k}>
                    <Link href={`/admin/bookings?status=${k}`} className="flex items-center gap-2.5 hover:text-brand-700">
                      <span className={cn("size-2.5 rounded-full", STATUS_COLOR[k])} />
                      <span className="flex-1 text-ink/80">{label}</span>
                      <span className="font-semibold tabular-nums">{d.statusCounts[k] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted">No bookings yet. They will appear here as guests submit requests.</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Upcoming trips" action={<PanelLink href="/admin/bookings">All bookings</PanelLink>} bodyClassName="p-0">
          {d.upcomingTrips.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="text-left text-xs text-muted">
                  <th className="px-4 py-3 sm:px-5 font-medium">Reference</th><th className="px-4 py-3 sm:px-5 font-medium">Guest</th>
                  <th className="px-4 py-3 sm:px-5 font-medium">Pickup</th><th className="px-4 py-3 sm:px-5 font-medium">Vehicle</th><th className="px-4 py-3 sm:px-5 font-medium">Status</th>
                </tr></thead>
                <tbody className="divide-y divide-line/70">
                  {d.upcomingTrips.map((b) => (
                    <tr key={b.id} className="hover:bg-surface/60">
                      <td className="px-4 py-3 sm:px-5"><Link href={`/admin/bookings/${b.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{b.reference}</Link></td>
                      <td className="px-4 py-3 sm:px-5">{b.guest_name}</td>
                      <td className="px-4 py-3 sm:px-5 whitespace-nowrap text-muted">{formatDateTime(b.start_at)}</td>
                      <td className="px-4 py-3 sm:px-5 text-muted">{(b.model as unknown as { name: string }).name}{b.vehicle ? ` · ${(b.vehicle as unknown as { registration_no: string }).registration_no}` : ""}</td>
                      <td className="px-4 py-3 sm:px-5"><Badge tone={b.status === "pending_confirmation" ? "amber" : "green"}>{BOOKING_STATUS_LABEL[b.status]}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={CalendarCheck} title="No upcoming trips" text="Confirmed bookings with a future pickup appear here." />
          )}
        </Panel>

        <div className="space-y-4 sm:space-y-6">
          <Panel title="Latest enquiries" action={<PanelLink href="/admin/enquiries">View all</PanelLink>} bodyClassName="p-0">
            {d.recentEnquiries.length ? (
              <ul className="divide-y divide-line/70">
                {d.recentEnquiries.map((e) => {
                  const lead = e.lead as unknown as { full_name: string; phone: string } | null;
                  return (
                    <li key={e.id}>
                      <Link href={`/admin/enquiries/${e.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface/60">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 uppercase">{lead?.full_name?.slice(0, 2)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{lead?.full_name}</span>
                          <span className="block text-xs text-muted">{TRIP_LABELS[e.trip_type as TripType]} · {formatDateTime(e.created_at)}</span>
                        </span>
                        <Badge tone={e.status === "new" ? "brand" : "slate"}>{e.status}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={Inbox} title="No enquiries yet" text="New trip requests from the website appear here." />
            )}
          </Panel>

          <Panel title="Quick actions">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {quick.map((q) => (
                <Link key={q.href} href={q.href} className="flex items-center gap-2.5 rounded-xl border border-line/80 px-3 py-2.5 text-sm font-medium text-ink/80 transition hover:border-brand-200 hover:bg-brand-50/60 hover:text-brand-700">
                  <q.icon className="size-4 text-brand-500" aria-hidden /> {q.label}
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
