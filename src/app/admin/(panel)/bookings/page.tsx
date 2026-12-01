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
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { BOOKING_STATUS_LABEL } from "@/modules/bookings/admin-service";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { routeOf, whenLabel } from "@/components/admin/crm/list-bits";
import { BookingsList } from "@/components/admin/crm/bookings-list";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";

const STATUSES = Object.keys(BOOKING_STATUS_LABEL);
const SORTS = { created_at: "Received", start_at: "Trip date", fare_total: "Fare" } as const;
/** Trips that should have started (or been confirmed) by now. */
const OPEN = new Set(["pending_confirmation", "confirmed", "assigned"]);


/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON and embedded rows from Supabase */

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin("crm");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = (sp.sort && sp.sort in SORTS ? sp.sort : "created_at") as keyof typeof SORTS;
  const db = serviceClient();
  let q = db.from("bookings")
    .select("id, reference, status, guest_name, guest_phone, start_at, fare_total, customer_total, is_custom_quote, created_at, trip_type, journey, vehicle_id, model:vehicle_models(name), vehicle:vehicles(registration_no)", { count: "exact" })
    .order(sort, { ascending: sp.dir === "asc" });
  if (sp.status && STATUSES.includes(sp.status)) q = q.eq("status", sp.status);
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) q = q.or(`reference.ilike.%${term}%,guest_name.ilike.%${term}%,guest_phone.ilike.%${term}%,contact_email.ilike.%${term}%`);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("start_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("start_at", `${sp.to}T23:59:59+05:30`);
  const [{ data, count, error: loadError }, { data: statusRows }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db.from("bookings").select("status").limit(10000),
  ]);
  const counts: Record<string, number> = {};
  for (const r of (statusRows ?? []) as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1;
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const filtered = Boolean(term || sp.from || sp.to);
  const now = Date.now();

  const rows = ((data ?? []) as any[]).map((b) => {
    const price = b.customer_total != null ? Number(b.customer_total) : b.fare_total != null && !b.is_custom_quote ? Number(b.fare_total) : null;
    const reg: string | null = b.vehicle?.registration_no ?? null;
    return {
      id: b.id as string, href: `/admin/bookings/${b.id}`, name: b.guest_name as string, phone: b.guest_phone as string | null, reference: b.reference as string,
      status: b.status as string, statusLabel: BOOKING_STATUS_LABEL[b.status] ?? b.status, when: whenLabel(b.start_at), trip: [TRIP_LABELS[b.trip_type as TripType], routeOf(b.journey)].filter(Boolean).join(" · "),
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
          <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><a href="/api/admin/bookings-export" download><Download aria-hidden /> Export</a></Button>
          <Button asChild size="sm" className="h-10 rounded-xl"><Link href="/admin/bookings/new"><Plus aria-hidden /> New booking</Link></Button>
        </>}
      />
      <div className="mb-4">
        <SegmentedTabs label="Status" items={[["", "All", allCount] as const, ...STATUSES.map((st) => [st, BOOKING_STATUS_LABEL[st]!, counts[st] ?? 0] as const)]
          .map(([v, l, n]) => ({ href: qs({ status: v || undefined, page: undefined }), label: l, count: n, active: (sp.status ?? "") === v }))} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
      <AdminFilterBar
        id="filters-bookings"
        activeCount={[sp.from, sp.to, sort !== "created_at", sp.dir === "asc"].filter(Boolean).length}
        search={
          <label className="relative sm:min-w-56 sm:flex-1">
            <span className="sr-only">Search bookings</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" defaultValue={sp.q} placeholder="Reference, name, phone, email" className="h-10 rounded-xl bg-white pl-9" />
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
            <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
            <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted">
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
        <BookingsList rows={rows} />
      ) : (
        <div className="flex flex-col items-center px-4 py-14 text-center">
          <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><CalendarX className="size-5 text-muted" aria-hidden /></span>
          <p className="text-sm font-semibold text-ink">No bookings found</p>
          <p className="mt-1 max-w-xs text-xs text-muted">{filtered ? "Try a different search or dates." : sp.status ? "Nothing with this status right now." : "Booking requests from the website appear here."}</p>
          {filtered && <Link href={sp.status ? `/admin/bookings?status=${sp.status}` : "/admin/bookings"} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link>}
        </div>
      )}
      <Pager page={page} pages={pages} total={count ?? 0} params={sp} base="/admin/bookings" />
      </div>
    </div>
  );
}
