import Link from "next/link";
import { FileText, Plus, RotateCcw, Search } from "lucide-react";
import { dayLabel, EmptyState, routeOf, whenLabel } from "@/components/admin/crm/list-bits";
import { QuotationsList, type QuotationRow } from "@/components/admin/crm/quotations-list";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/utils";
import { PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { listQuotations, quotationCounts } from "@/modules/crm/server/lists";
import {
  emptyTrip, istToISO, journeyFromTrip, QUOTATION_STATUS_LABEL, SERVICE_LABEL, SERVICE_TYPES, todayIST, type ServiceType, type TripForm,
} from "@/modules/crm/shared";

export const metadata = { title: "Quotations" };

const STATUSES = Object.keys(QUOTATION_STATUS_LABEL);
/** Drafts and sent quotations still count on their validity date. */
const LIVE = new Set(["draft", "sent"]);

/**
 * Quotations: status tabs with counts, search, and one row per quotation that opens a quick view
 * with the PDF and sharing. Query names: status, service, q, dir, page.
 */
export default async function QuotationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin("crm");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : "";
  const service = sp.service && (SERVICE_TYPES as string[]).includes(sp.service) ? sp.service : "";
  const term = sp.q?.trim().slice(0, 40) ?? "";
  const [{ rows: data, count, error: loadError }, counts] = await Promise.all([
    listQuotations({ status, service, q: term, page, ascending: sp.dir === "asc" }),
    quotationCounts(),
  ]);
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const filtered = Boolean(term || service);
  const today = todayIST();

  const rows: QuotationRow[] = data.map((q) => {
    const svc = q.service_type as ServiceType;
    const trip: TripForm = { ...emptyTrip(), ...(q.trip ?? {}) };
    return {
      id: q.id, href: `/admin/quotations/${q.id}`, number: q.number ?? null, name: q.customer_name, phone: q.customer_phone ?? null, email: q.customer_email ?? null,
      status: q.status, statusLabel: QUOTATION_STATUS_LABEL[q.status] ?? q.status, test: Boolean(q.is_test),
      service: SERVICE_LABEL[svc] ?? svc, model: q.model?.name ?? null,
      route: trip.pickup || trip.destination ? routeOf(journeyFromTrip(svc, trip)) : "",
      travel: trip.startAt ? whenLabel(istToISO(trip.startAt)) : null,
      total: Number(q.total), validUntil: q.valid_until ? dayLabel(q.valid_until) : null, validUntilFull: q.valid_until ? dayLabel(q.valid_until, false) : null,
      expired: LIVE.has(q.status) && Boolean(q.valid_until) && q.valid_until < today,
      bookingHref: q.booking_id ? `/admin/bookings/${q.booking_id}` : null, enquiryHref: q.enquiry_id ? `/admin/enquiries/${q.enquiry_id}` : null,
      created: whenLabel(q.created_at), createdFull: formatDateTime(q.created_at),
    };
  });
  const reset = status ? `/admin/quotations?status=${status}` : "/admin/quotations";

  return (
    <div>
      <PageTitle
        title="Quotations"
        count={count}
        description="Prices sent to customers. Accepted ones turn into bookings."
        actions={<Button asChild size="sm" className="h-10"><Link href="/admin/quotations/new"><Plus aria-hidden /> New quotation</Link></Button>}
      />
      <div className="mb-4">
        <SegmentedTabs label="Status" items={[["", "All", allCount] as const, ...STATUSES.map((st) => [st, QUOTATION_STATUS_LABEL[st]!, counts[st] ?? 0] as const)]
          .map(([v, l, n]) => ({ href: qs({ status: v || undefined, page: undefined }), label: l, count: n, active: status === v }))} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <AdminFilterBar
          id="filters-quotations"
          activeCount={[service, sp.dir === "asc"].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search quotations</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Number, name or mobile" className="h-10 bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-48"><Select size="sm" name="service" aria-label="Service" defaultValue={service} options={[{ value: "", label: "Service: All" }, ...SERVICE_TYPES.map((k) => ({ value: k, label: SERVICE_LABEL[k] }))]} /></div>
              <div className="min-w-0 sm:w-32"><Select size="sm" name="dir" aria-label="Order" defaultValue={sp.dir ?? "desc"} options={[{ value: "desc", label: "Newest first" }, { value: "asc", label: "Oldest first" }]} /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 bg-white text-muted"><Link href={reset}><RotateCcw aria-hidden /> Reset</Link></Button>
            </>
          }
        >
          {/* Status comes from the tabs above; keep it when other filters are applied. */}
          {status && <input type="hidden" name="status" value={status} />}
        </AdminFilterBar>

        {loadError ? (
          <p role="alert" className="px-4 py-14 text-center text-sm text-red-700">The quotations couldn&apos;t load. Refresh the page to try again.</p>
        ) : rows.length ? (
          <QuotationsList rows={rows} canDeleteAccepted={can(admin.role, "system")} />
        ) : (
          <EmptyState icon={<FileText />} title="No quotations found"
            text={filtered ? "Try a different search or service." : status ? "Nothing with this status right now." : "Quotations you create appear here."}
            action={filtered ? <Link href={reset} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />
        )}

        <Pager page={page} pages={pages} total={count} params={sp} base="/admin/quotations" />
      </div>
    </div>
  );
}
