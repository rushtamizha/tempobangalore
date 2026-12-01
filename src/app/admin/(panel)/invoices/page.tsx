import Link from "next/link";
import { FileDown, FileText, RotateCcw, Search } from "lucide-react";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { InvoiceChooser } from "@/components/admin/crm/invoice-chooser";
import { PeriodPresets, periodLabel, StatStrip } from "@/components/admin/crm/money-bits";
import { ListHead, SegmentedTabs } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { PageTitle, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { PURPOSE_LABEL, type InvoicePurpose } from "@/modules/crm/documents/model";
import { readyToInvoice } from "@/modules/crm/server/invoicing";
import { listDocuments, monthRange } from "@/modules/crm/server/lists";
import { DOC_KIND_LABEL, rupees } from "@/modules/crm/shared";

export const metadata = { title: "Invoices" };

type Search = { kind?: string; status?: string; q?: string; from?: string; to?: string };

const KINDS = [["invoice", "Invoices"], ["proforma", "Proforma"], ["credit_note", "Credit notes"], ["debit_note", "Debit notes"]] as const;
const STATUS_LABEL: Record<string, string> = { draft: "Draft", issued: "Issued", cancelled: "Cancelled" };
const day = (iso: string, year = true) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year && { year: "numeric" }), timeZone: "UTC" });

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/** Desktop row layout: document, customer, date, status, before GST, GST, total, PDF. */
const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_2.5rem]";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin("billing");
  const sp = await searchParams;
  const range = monthRange(sp.from, sp.to);
  const kind = KINDS.some(([k]) => k === sp.kind) ? sp.kind : undefined;
  const status = sp.status && sp.status in STATUS_LABEL ? sp.status : undefined;
  const term = sp.q?.trim().slice(0, 40).toLowerCase() ?? "";
  const [all, ready] = await Promise.all([listDocuments(range), readyToInvoice()]);

  // Tab counts and period totals use everything in the period; the list below applies the filters.
  const byKind: Record<string, number> = {};
  for (const d of all) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
  const rows = all.filter((d) => (!kind || d.kind === kind) && (!status || d.status === status) && (!term || String(d.number ?? "").toLowerCase().includes(term)));
  const issued = all.filter((d) => d.status === "issued");
  const total = (kinds: string[], k = "total") => issued.filter((d) => kinds.includes(d.kind)).reduce((s, d) => s + Number(d[k] ?? 0), 0);
  const gstOf = (d: any) => Number(d.cgst) + Number(d.sgst) + Number(d.igst);
  const invoiced = total(["invoice", "debit_note"]);
  const credited = total(["credit_note"]);
  const gst = issued.filter((d) => d.kind !== "proforma").reduce((s, d) => s + (d.kind === "credit_note" ? -1 : 1) * gstOf(d), 0);
  const drafts = all.filter((d) => d.status === "draft").length;

  const params = { ...sp, ...range };
  const qs = (o: Record<string, string | undefined>) => `/admin/invoices?${new URLSearchParams(Object.entries({ ...params, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const period = periodLabel(range);
  const filtered = Boolean(status || term);
  const stats = [
    { label: "Invoiced", value: rupees(invoiced), sub: "Issued invoices and debit notes" },
    { label: "Credit notes", value: credited ? `− ${rupees(credited)}` : rupees(0), sub: "Refunds and discounts" },
    { label: "Net", value: rupees(invoiced - credited), sub: "Invoiced less credit notes" },
    { label: "GST", value: rupees(gst), sub: "Included in the net" },
    { label: "Drafts", value: String(drafts), sub: drafts ? "Not issued yet" : "Nothing waiting", href: drafts ? qs({ status: "draft", kind: undefined }) : undefined, warn: drafts > 0 },
  ];

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <PageTitle title="Invoices and notes" count={rows.length} description={`${period}. Totals count issued documents only; proforma invoices are left out.`} />

      <Panel title="Ready to invoice" description="Money received that no invoice covers yet, and finished trips waiting for their final invoice."
        action={ready.length ? <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">{ready.length} waiting</span> : undefined}
        bodyClassName={ready.length ? "p-0 sm:p-0" : undefined}>
        {ready.length ? (
          <ul className="divide-y divide-line/70">
            {ready.map((o) => {
              const waiting = o.payments.reduce((sum, p) => sum + p.amount, 0);
              return (
                <li key={o.bookingId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <Link href={`/admin/bookings/${o.bookingId}?tab=documents`} className="font-medium text-ink hover:text-brand-700">{o.customer}</Link>
                      <span className="font-mono text-xs text-muted">{o.reference}</span>
                      {o.isTest && <Badge tone="amber">Test</Badge>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className={cn("rounded-md px-1.5 py-0.5 font-medium", waiting > 0 ? "bg-amber-50 text-amber-800" : "bg-brand-50 text-brand-700")}>
                        {waiting > 0 ? `${rupees(waiting)} received, not invoiced` : "Trip completed, final invoice due"}
                      </span>
                      <span>Trip {day(new Date(new Date(o.tripDate).getTime() + 330 * 60_000).toISOString().slice(0, 10), false)}</span>
                      {o.prior.length > 0 && <span>Invoiced so far: {o.prior.map((p) => `${p.number} (${PURPOSE_LABEL[p.purpose].toLowerCase()})`).join(", ")}</span>}
                    </p>
                  </div>
                  <InvoiceChooser options={o} />
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted">Nothing waiting. When a customer pays an advance, the booking shows up here.</p>}
      </Panel>

      <StatStrip label={`Totals for ${period}`} stats={stats} />

      <SegmentedTabs label="Document type" items={[["", "All", all.length] as const, ...KINDS.map(([k, l]) => [k, l, byKind[k] ?? 0] as const)]
        .map(([k, l, n]) => ({ href: qs({ kind: k || undefined }), label: l, count: n, active: (kind ?? "") === k }))} />

      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
        <PeriodPresets range={range} href={(p) => qs({ from: p.from, to: p.to })} />
        <AdminFilterBar
          id="filters-invoices"
          activeCount={[status, sp.from, sp.to].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search by number</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Number, like TTB/26-27/0001" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-36"><Select size="sm" name="status" aria-label="Status" defaultValue={status ?? ""} options={[{ value: "", label: "Any status" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={range.from} aria-label="From" placeholder="From" /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={range.to} aria-label="To" placeholder="To" /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted">
                <Link href={kind ? `/admin/invoices?kind=${kind}` : "/admin/invoices"}><RotateCcw aria-hidden /> Reset</Link>
              </Button>
            </>
          }
        >
          {kind && <input type="hidden" name="kind" value={kind} />}
        </AdminFilterBar>

        {rows.length ? (
          <>
            {/* Phones: one card per document; the whole card opens it. */}
            <ul className="divide-y divide-line/70 md:hidden">
              {rows.map((d) => (
                <li key={d.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface/60">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/invoices/${d.id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">{DOC_KIND_LABEL[d.kind]}{d.kind === "invoice" ? ` · ${PURPOSE_LABEL[(d.purpose ?? "final") as InvoicePurpose]}` : ""}</Link>
                      <span className="block font-mono text-xs text-muted">{d.number ?? "Draft, no number yet"}</span>
                    </div>
                    <Badge tone={statusTone(d.status)}>{STATUS_LABEL[d.status] ?? d.status}</Badge>
                  </div>
                  <p className="mt-2 truncate text-sm text-ink/85">{d.booking.guest_name} <span className="font-mono text-xs text-muted">{d.booking.reference}</span></p>
                  <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                    <span className="text-xs text-muted">{day(d.doc_date)}</span>
                    <span className={cn("font-semibold tabular-nums", d.kind === "credit_note" && "text-red-600")}>{d.kind === "credit_note" ? "− " : ""}{rupees(d.total)}</span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablets and up: one row per document, the whole row opens it. */}
            <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
              <div className="min-w-[920px]">
                <ListHead cols={COLS}>
                  <span>Document</span><span>Customer</span><span>Date</span><span>Status</span><span className="text-right">Before GST</span><span className="text-right">GST</span><span className="text-right">Total</span><span />
                </ListHead>
                <ul>
                  {rows.map((d) => (
                    <li key={d.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line/60 px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface/50`}>
                      <div className="min-w-0">
                        <Link href={`/admin/invoices/${d.id}`} className="block truncate font-medium text-ink after:absolute after:inset-0">
                          {DOC_KIND_LABEL[d.kind]}{d.kind === "invoice" ? ` · ${PURPOSE_LABEL[(d.purpose ?? "final") as InvoicePurpose]}` : ""}
                        </Link>
                        <span className="block font-mono text-xs text-muted">{d.number ?? "Draft, no number yet"}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="block truncate text-ink/85">{d.booking.guest_name}</span>
                        <span className="block font-mono text-xs text-muted">{d.booking.reference}</span>
                      </div>
                      <div className="text-ink/85">{day(d.doc_date)}</div>
                      <div><Badge tone={statusTone(d.status)}>{STATUS_LABEL[d.status] ?? d.status}</Badge></div>
                      <div className="text-right tabular-nums text-ink/85">{rupees(d.taxable)}</div>
                      <div className="text-right tabular-nums text-muted">{rupees(gstOf(d))}</div>
                      <div className={cn("text-right font-semibold tabular-nums", d.kind === "credit_note" ? "text-red-600" : "text-ink")}>{d.kind === "credit_note" ? "− " : ""}{rupees(d.total)}</div>
                      <a href={`/api/admin/documents/document/${d.id}`} target="_blank" rel="noopener" aria-label={`PDF of ${d.number ?? "draft"}`} title="Open PDF"
                        className="relative z-10 grid size-8 place-items-center justify-self-end rounded-lg border border-line text-muted transition-colors hover:border-ink/20 hover:text-ink">
                        <FileDown className="size-4" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><FileText className="size-5 text-muted" aria-hidden /></span>
            <p className="text-sm font-semibold text-ink">No {kind ? KINDS.find(([k]) => k === kind)![1].toLowerCase() : "invoices or notes"} for {period}</p>
            <p className="mt-1 max-w-xs text-xs text-muted">{filtered ? "Try a different number or status." : "Pick another period above, or create an invoice from a booking."}</p>
            {filtered && <Link href={qs({ status: undefined, q: undefined })} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link>}
          </div>
        )}
      </div>
    </div>
  );
}
