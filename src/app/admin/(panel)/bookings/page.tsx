import Link from "next/link";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { PageTitle } from "@/components/admin/ui";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { CalendarX, Download, Plus, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { BOOKING_STATUS_LABEL } from "@/modules/bookings/admin-service";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { routeOf, tripRoute, whenLabel } from "@/components/admin/crm/list-bits";
import { BookingsList } from "@/components/admin/crm/bookings-list";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";

/**
 * Status tabs in the order the work moves. New (a request with no quotation yet) opens first; Quoted has one.
 * Cancelled also holds the requests we declined. There's no All tab: the team browses one status at a time, and a
 * search looks through every booking.
 */
type Tab = { key: string; label: string; statuses: string[]; quoted?: boolean };
const TABS: Tab[] = [
  { key: "new", label: "New", statuses: ["pending_confirmation"], quoted: false },
  { key: "quoted", label: "Quoted", statuses: ["pending_confirmation"], quoted: true },
  { key: "confirmed", label: "Confirmed", statuses: ["confirmed"] },
  { key: "assigned", label: "Vehicle assigned", statuses: ["assigned"] },
  { key: "in_progress", label: "Trip in progress", statuses: ["in_progress"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled", "declined"] },
];
/** Links from the top bar (Pending) and the Overview (To confirm) ask for every request still waiting: New and Quoted. */
const WAITING: Tab = { key: "pending_confirmation", label: "Waiting", statuses: ["pending_confirmation"] };
const tabOf = (r: { status: string; quotation_id: string | null }) =>
  r.status === "pending_confirmation" ? (r.quotation_id ? "quoted" : "new") : r.status === "declined" ? "cancelled" : r.status;
const SORTS = { created_at: "Received", start_at: "Trip date", fare_total: "Fare" } as const;
/** Trips that should have started (or been confirmed) by now. */
const OPEN = new Set(["pending_confirmation", "confirmed", "assigned"]);


/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON and embedded rows from Supabase */

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin("crm");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = (sp.sort && sp.sort in SORTS ? sp.sort : "created_at") as keyof typeof SORTS;
  const db = serviceClient();
  let q = db.from("bookings")
    .select("id, reference, status, quotation_id, guest_name, guest_phone, start_at, end_at, fare_total, customer_total, is_custom_quote, created_at, trip_type, journey, vehicle_id, model:vehicle_models(name), vehicle:vehicles(registration_no)", { count: "exact" })
    .order(sort, { ascending: sp.dir === "asc" });
  const term = sp.q ? escapeSearch(sp.q) : "";
  // A search, from the top bar or this page, looks through every booking whatever its status, so no tab applies.
  // No status opens New. ?status=declined (older links) opens the Cancelled tab, which holds both.
  const tab = term ? null
    : !sp.status ? TABS[0]! : sp.status === WAITING.key ? WAITING : TABS.find((t) => t.key === sp.status || t.statuses.includes(sp.status ?? "")) ?? TABS[0]!;
  if (tab?.statuses.length) q = q.in("status", tab.statuses);
  if (tab?.quoted === false) q = q.is("quotation_id", null);
  if (tab?.quoted === true) q = q.not("quotation_id", "is", null);
  if (term) q = q.or(`reference.ilike.%${term}%,guest_name.ilike.%${term}%,guest_phone.ilike.%${term}%,contact_email.ilike.%${term}%`);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("start_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("start_at", `${sp.to}T23:59:59+05:30`);
  const [{ data, count, error: loadError }, { data: statusRows }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db.from("bookings").select("status, quotation_id").limit(10000),
  ]);
  const counts: Record<string, number> = {};
  for (const r of (statusRows ?? []) as { status: string; quotation_id: string | null }[]) counts[tabOf(r)] = (counts[tabOf(r)] ?? 0) + 1;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const filtered = Boolean(term || sp.from || sp.to);
  const now = Date.now();

  const rows = ((data ?? []) as any[]).map((b) => {
    const price = b.customer_total != null ? Number(b.customer_total) : b.fare_total != null && !b.is_custom_quote ? Number(b.fare_total) : null;
    const reg: string | null = b.vehicle?.registration_no ?? null;
    return {
      id: b.id as string, href: `/admin/bookings/${b.id}`, name: b.guest_name as string, phone: b.guest_phone as string | null, reference: b.reference as string,
      status: b.status as string, statusLabel: tabOf(b) === "new" ? "New" : BOOKING_STATUS_LABEL[b.status] ?? b.status, when: whenLabel(b.start_at), trip: [TRIP_LABELS[b.trip_type as TripType], routeOf(b.journey)].filter(Boolean).join(" · "),
      route: tripRoute(b.journey, TRIP_LABELS[b.trip_type as TripType] ?? "Trip"), returnWhen: b.trip_type === "round_trip" && b.end_at ? whenLabel(b.end_at) : null,
      model: b.model?.name ?? "Vehicle", reg, needsVehicle: !reg && (b.status === "confirmed" || b.status === "assigned"),
      price, late: OPEN.has(b.status) && new Date(b.start_at).getTime() < now, received: whenLabel(b.created_at), receivedFull: formatDateTime(b.created_at),
    };
  });
  return (
    <div>
      <PageTitle
        title="Bookings"
        count={count ?? 0}
        description="Confirm, assign vehicles and track every trip request."
        actions={<>
          <Button asChild variant="outline" size="sm" className="h-10 bg-white"><a href="/api/admin/bookings-export" download><Download aria-hidden /> Export</a></Button>
          <Button asChild size="sm" className="h-10"><Link href="/admin/bookings/new"><Plus aria-hidden /> New booking</Link></Button>
        </>}
      />
      <div className="mb-4">
        <SegmentedTabs label="Status" items={TABS.map((t) => ({
          // A tab ends a search and shows that status.
          href: qs({ status: t === TABS[0] ? undefined : t.key, page: undefined, q: undefined }), label: t.label, count: counts[t.key] ?? 0,
          active: tab === WAITING ? t.statuses.includes("pending_confirmation") && t.quoted !== undefined : tab?.key === t.key,
        }))} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <AdminFilterBar
        id="filters-bookings"
        activeCount={[sp.from, sp.to, sort !== "created_at", sp.dir === "asc"].filter(Boolean).length}
        search={
          <label className="relative sm:min-w-56 sm:flex-1">
            <span className="sr-only">Search bookings</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" defaultValue={sp.q} placeholder="Reference, name, phone, email" className="h-10 bg-white pl-9" />
          </label>
        }
        filters={
          <>
            <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={sp.from} aria-label="Trip from" placeholder="Trip from" /></div>
            <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={sp.to} aria-label="Trip to" placeholder="Trip to" /></div>
            <div className="min-w-0 sm:w-40"><Select size="sm" name="sort" aria-label="Sort by" defaultValue={sort} options={Object.entries(SORTS).map(([k, l]) => ({ value: k, label: `Sort: ${l}` }))} /></div>
            <div className="min-w-0 sm:w-32"><Select size="sm" name="dir" aria-label="Order" defaultValue={sp.dir ?? "desc"} options={[{ value: "desc", label: "Newest first" }, { value: "asc", label: "Oldest first" }]} /></div>
          </>
        }
        actions={
          <>
            <FilterSubmitButton size="sm" className="h-10">Apply</FilterSubmitButton>
            <Button asChild variant="outline" size="sm" className="h-10 bg-white text-muted">
              <Link href={sp.status ? `/admin/bookings?status=${sp.status}` : "/admin/bookings"}><RotateCcw aria-hidden /> Reset</Link>
            </Button>
          </>
        }
      >
        {/* Status comes from the tabs above; keep it when other filters are applied. */}
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
      </AdminFilterBar>

      {loadError ? (
        <p role="alert" className="px-4 py-14 text-center text-sm text-red-700">The bookings couldn&apos;t load. Refresh the page to try again.</p>
      ) : rows.length ? (
        <BookingsList rows={rows} canDelete={can(admin.role, "system")} />
      ) : (
        <div className="flex flex-col items-center px-4 py-14 text-center">
          <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><CalendarX className="size-5 text-muted" aria-hidden /></span>
          <p className="text-sm font-semibold text-ink">No bookings found</p>
          <p className="mt-1 max-w-xs text-xs text-muted">{filtered ? "Try a different search or dates." : tab?.key === "new" ? "New booking requests from the website appear here." : "Nothing with this status right now."}</p>
          {filtered && <Link href={sp.status ? `/admin/bookings?status=${sp.status}` : "/admin/bookings"} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link>}
        </div>
      )}
      <Pager page={page} pages={pages} total={count ?? 0} params={sp} base="/admin/bookings" />
      </div>
    </div>
  );
}
