import Link from "next/link";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { PageTitle } from "@/components/admin/ui";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Download, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/misc";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime, formatINR } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { BOOKING_STATUS_LABEL } from "@/modules/bookings/admin-service";

const STATUSES = Object.keys(BOOKING_STATUS_LABEL);

function StatusBadge({ status }: { status: string }) {
  const tone = status === "pending_confirmation" ? "amber" : ["cancelled", "declined"].includes(status) ? "red" : "green";
  return <Badge tone={tone}>{BOOKING_STATUS_LABEL[status]}</Badge>;
}
const SORTS = { created_at: "Received", start_at: "Trip date", fare_total: "Fare" } as const;

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = (sp.sort && sp.sort in SORTS ? sp.sort : "created_at") as keyof typeof SORTS;
  let q = serviceClient().from("bookings")
    .select("id, reference, status, guest_name, guest_phone, start_at, fare_total, is_custom_quote, created_at, trip_type, model:vehicle_models(name), vehicle:vehicles(registration_no)", { count: "exact" })
    .order(sort, { ascending: sp.dir === "asc" });
  if (sp.status && STATUSES.includes(sp.status)) q = q.eq("status", sp.status);
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) q = q.or(`reference.ilike.%${term}%,guest_name.ilike.%${term}%,guest_phone.ilike.%${term}%,contact_email.ilike.%${term}%`);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("start_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("start_at", `${sp.to}T23:59:59+05:30`);
  const { data, count } = await q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div>
      <PageTitle
        title="Bookings"
        count={count ?? 0}
        description="Confirm, assign vehicles and track every trip request."
        actions={<Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><a href="/api/admin/bookings-export" download><Download aria-hidden /> Export</a></Button>}
      />
      <nav aria-label="Status" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-line/80">
        {[["", "All"], ...STATUSES.map((st) => [st, BOOKING_STATUS_LABEL[st]!])].map(([v, l]) => (
          <Link key={v} href={qs({ status: v || undefined, page: undefined })} aria-current={(sp.status ?? "") === v ? "page" : undefined}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${(sp.status ?? "") === v ? "bg-ink text-white" : "text-muted hover:bg-surface hover:text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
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

      {/* Phones: one card per booking. */}
      <ul className="divide-y divide-line/70 md:hidden">
        {(data ?? []).map((b) => (
          <li key={b.id} className="relative px-4 py-3.5 transition-colors hover:bg-brand-50/40">
            <div className="flex items-start justify-between gap-3">
              <Link href={`/admin/bookings/${b.id}`} className="font-mono font-semibold text-brand-700 after:absolute after:inset-0">{b.reference}</Link>
              <StatusBadge status={b.status} />
            </div>
            <p className="mt-1 text-sm font-medium text-ink">{b.guest_name} <span className="font-normal text-muted">· {b.guest_phone}</span></p>
            <dl className="mt-2 grid grid-cols-1 gap-1.5 text-sm">
              {[
                ["Trip date", formatDateTime(b.start_at)],
                ["Vehicle", `${(b.model as unknown as { name: string }).name}${b.vehicle ? ` · ${(b.vehicle as unknown as { registration_no: string }).registration_no}` : ""}`],
                ["Fare", b.is_custom_quote ? "Custom quote" : b.fare_total ? formatINR(Number(b.fare_total)) : "—"],
                ["Received", formatDateTime(b.created_at)],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-xs leading-5 text-muted">{k}</dt>
                  <dd className="min-w-0 text-right text-ink/85 [overflow-wrap:anywhere]">{v}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
        {!data?.length && <li className="px-4 py-14 text-center text-muted">No bookings found.</li>}
      </ul>

      {/* Tablets and up: the full table. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-surface/70 text-left text-xs text-muted"><tr>{["Reference", "Guest", "Trip date", "Vehicle", "Fare", "Status", "Received"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line/70">
            {(data ?? []).map((b) => (
              <tr key={b.id} className="transition-colors hover:bg-brand-50/40">
                <td className="px-4 py-3.5"><Link href={`/admin/bookings/${b.id}`} className="font-mono font-semibold text-brand-700 hover:underline">{b.reference}</Link></td>
                <td className="px-4 py-3.5">{b.guest_name}<span className="block text-xs text-muted">{b.guest_phone}</span></td>
                <td className="px-4 py-3.5">{formatDateTime(b.start_at)}</td>
                <td className="px-4 py-3.5">{(b.model as unknown as { name: string }).name}{b.vehicle && <span className="block text-xs text-muted">{(b.vehicle as unknown as { registration_no: string }).registration_no}</span>}</td>
                <td className="px-4 py-3.5">{b.is_custom_quote ? <Badge tone="amber">Quote</Badge> : b.fare_total ? formatINR(Number(b.fare_total)) : "—"}</td>
                <td className="px-4 py-3.5"><StatusBadge status={b.status} /></td>
                <td className="px-4 py-3.5 text-muted">{formatDateTime(b.created_at)}</td>
              </tr>
            ))}
            {!data?.length && <tr><td colSpan={7} className="px-4 py-16 text-center text-muted">No bookings found.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line/80 px-4 py-3 text-sm">
          <span className="text-muted">Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Button asChild variant="outline" size="sm"><Link href={qs({ page: String(page - 1) })}>Previous</Link></Button>}
            {page < pages && <Button asChild variant="outline" size="sm"><Link href={qs({ page: String(page + 1) })}>Next</Link></Button>}
          </div>
        </nav>
      )}
      </div>
    </div>
  );
}
