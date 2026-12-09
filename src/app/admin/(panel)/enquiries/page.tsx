import Link from "next/link";
import { Download, Inbox, Plus, RotateCcw, Search } from "lucide-react";
import { routeOf, tripRoute, whenLabel } from "@/components/admin/crm/list-bits";
import { EnquiriesList } from "@/components/admin/crm/enquiries-list";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Select } from "@/components/ui/select";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime, istLocalToISO } from "@/lib/utils";
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { ENQUIRY_STATUS_LABEL } from "@/modules/crm/shared";

/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON and embedded rows from Supabase */

const STATUSES = Object.keys(ENQUIRY_STATUS_LABEL);
/** Still being worked on: these need a reply or a follow-up. */
const OPEN = new Set(["new", "contacted", "quoted"]);
const DAY = 86_400_000;

/**
 * Enquiries list: status tabs with counts, then one row per enquiry that opens it, with the trip,
 * travel date, follow-up and quick Call / WhatsApp. Query names (q, f_status, f_trip_type, from, to)
 * match the generic list, so Export downloads what is on screen.
 */
export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin("crm");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.f_status && STATUSES.includes(sp.f_status) ? sp.f_status : "";
  const trip = sp.f_trip_type && sp.f_trip_type in TRIP_LABELS ? sp.f_trip_type : "";
  const db = serviceClient();

  let q = db.from("enquiries")
    .select("id, status, trip_type, journey, pickup_address, next_follow_up_at, created_at, is_test, passenger_count, capacity, lead:guest_leads(full_name, phone)", { count: "exact" })
    .order("created_at", { ascending: sp.dir === "asc" });
  if (status) q = q.eq("status", status);
  if (trip) q = q.eq("trip_type", trip);
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) {
    // Names and phones live on the guest record, so find matching guests first.
    const { data: leads } = await db.from("guest_leads").select("id").or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`).limit(200);
    const ids = (leads ?? []).map((l) => l.id);
    q = q.or([`pickup_address.ilike.%${term}%`, `notes.ilike.%${term}%`, ids.length ? `lead_id.in.(${ids.join(",")})` : ""].filter(Boolean).join(","));
  }
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("created_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("created_at", `${sp.to}T23:59:59+05:30`);

  const [{ data, count, error: loadError }, { data: statusRows }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db.from("enquiries").select("status").limit(10000),
  ]);
  const counts: Record<string, number> = {};
  for (const r of (statusRows ?? []) as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1;
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const filtered = Boolean(term || trip || sp.from || sp.to);
  const now = Date.now();

  const rows = ((data ?? []) as any[]).map((e) => {
    const name: string = e.lead?.full_name ?? "Guest";
    const pax = e.passenger_count ?? e.capacity;
    const travel = typeof e.journey?.pickupAt === "string" ? istLocalToISO(e.journey.pickupAt) : null;
    const follow = e.next_follow_up_at as string | null;
    const age = Math.floor((now - new Date(e.created_at).getTime()) / DAY);
    return {
      id: e.id as string, href: `/admin/enquiries/${e.id}`, name, phone: e.lead?.phone as string | undefined, status: e.status as string, statusLabel: ENQUIRY_STATUS_LABEL[e.status] ?? e.status, test: Boolean(e.is_test),
      trip: [TRIP_LABELS[e.trip_type as TripType], routeOf(e.journey) || String(e.pickup_address ?? "").split(",")[0], pax ? `${pax} people` : ""].filter(Boolean).join(" · "),
      route: tripRoute(e.journey, TRIP_LABELS[e.trip_type as TripType] ?? "Trip"), people: pax ? String(pax) : null,
      travel: travel ? whenLabel(travel) : null,
      follow: follow ? whenLabel(follow) : null, open: OPEN.has(e.status),
      overdue: Boolean(follow) && OPEN.has(e.status) && new Date(follow!).getTime() < now,
      waiting: e.status === "new" && age >= 1 ? `Not contacted for ${age} day${age === 1 ? "" : "s"}` : null,
      received: whenLabel(e.created_at), receivedFull: formatDateTime(e.created_at),
    };
  });
  return (
    <div>
      <PageTitle
        title="Enquiries"
        count={count ?? 0}
        description="Trip requests from the website and phone. Reply, follow up and turn them into bookings."
        actions={<>
          <Button asChild variant="outline" size="sm" className="h-10 bg-white"><a href={`/api/admin/export/enquiries${qs({ page: undefined })}`}><Download aria-hidden /> Export</a></Button>
          <Button asChild size="sm" className="h-10"><Link href="/admin/enquiries/new"><Plus aria-hidden /> New enquiry</Link></Button>
        </>}
      />
      <div className="mb-4">
        <SegmentedTabs label="Status" items={[["", "All", allCount] as const, ...STATUSES.map((st) => [st, ENQUIRY_STATUS_LABEL[st]!, counts[st] ?? 0] as const)]
          .map(([v, l, n]) => ({ href: qs({ f_status: v || undefined, page: undefined }), label: l, count: n, active: status === v }))} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <AdminFilterBar
          id="filters-enquiries"
          activeCount={[trip, sp.from, sp.to, sp.dir === "asc"].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search enquiries</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Name, phone, pickup or notes" className="h-10 bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-40"><Select size="sm" name="f_trip_type" aria-label="Trip type" defaultValue={trip} options={[{ value: "", label: "Trip: All" }, ...Object.entries(TRIP_LABELS).map(([k, l]) => ({ value: k, label: l }))]} /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={sp.from} aria-label="Received from" placeholder="Received from" /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={sp.to} aria-label="Received to" placeholder="Received to" /></div>
              <div className="min-w-0 sm:w-32"><Select size="sm" name="dir" aria-label="Order" defaultValue={sp.dir ?? "desc"} options={[{ value: "desc", label: "Newest first" }, { value: "asc", label: "Oldest first" }]} /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 bg-white text-muted">
                <Link href={status ? `/admin/enquiries?f_status=${status}` : "/admin/enquiries"}><RotateCcw aria-hidden /> Reset</Link>
              </Button>
            </>
          }
        >
          {/* Status comes from the tabs above; keep it when other filters are applied. */}
          {status && <input type="hidden" name="f_status" value={status} />}
        </AdminFilterBar>

        {loadError ? (
          <p role="alert" className="px-4 py-14 text-center text-sm text-red-700">The enquiries couldn&apos;t load. Refresh the page to try again.</p>
        ) : rows.length ? (
          <EnquiriesList rows={rows} canDelete={can(admin.role, "system")} />
        ) : (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><Inbox className="size-5 text-muted" aria-hidden /></span>
            <p className="text-sm font-semibold text-ink">No enquiries found</p>
            <p className="mt-1 max-w-xs text-xs text-muted">{filtered ? "Try a different search, trip type or dates." : status ? "Nothing with this status right now." : "Trip requests from the website appear here."}</p>
            {filtered && <Link href={status ? `/admin/enquiries?f_status=${status}` : "/admin/enquiries"} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link>}
          </div>
        )}

        <Pager page={page} pages={pages} total={count ?? 0} params={sp} base="/admin/enquiries" />
      </div>
    </div>
  );
}
