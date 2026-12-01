import Link from "next/link";
import { RotateCcw, Search, Wallet } from "lucide-react";
import { CustomerPaymentsList, type CustomerMoneyRow } from "@/components/admin/crm/customer-payments";
import { dayLabel, EmptyState, whenLabel } from "@/components/admin/crm/list-bits";
import { PeriodPresets, periodLabel, StatStrip } from "@/components/admin/crm/money-bits";
import { PaymentsList, type PaymentRow } from "@/components/admin/crm/payments-list";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/utils";
import { PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { customerAccounts, listPayments, monthRange } from "@/modules/crm/server/lists";
import { BOOKING_STATUS_LABEL, PAYMENT_KINDS, PAYMENT_KIND_LABEL, PAYMENT_MODES, PAYMENT_MODE_LABEL, rupees } from "@/modules/crm/shared";

export const metadata = { title: "Payments" };

type Search = { view?: string; kind?: string; mode?: string; from?: string; to?: string; q?: string; page?: string };
type Group = "advance" | "unpaid" | "paid";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const VIEWS = { advance: "Advance paid", unpaid: "No payment yet", paid: "Fully paid", all: "All payments" } as const;
const num = (x: unknown) => Number(x ?? 0) || 0;
const searchable = (term: string, ...xs: unknown[]) => !term || xs.some((x) => String(x ?? "").toLowerCase().includes(term));

/**
 * Payments, customer by customer: who has paid an advance and still owes the balance, who hasn't paid yet,
 * and who has paid in full. "All payments" lists every payment received in a period.
 */
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin("billing");
  const sp = await searchParams;
  const view = (sp.view && sp.view in VIEWS ? sp.view : "advance") as keyof typeof VIEWS;
  const accounts = await customerAccounts();

  // Each booking goes in one group by what has been paid against what is owed.
  const groups: Record<Group, { row: CustomerMoneyRow; start: string; last: string }[]> = { advance: [], unpaid: [], paid: [] };
  for (const b of accounts as any[]) {
    const f = b.finance;
    const total = num(f?.expected_total);
    const received = num(f?.received);
    const priceSet = total > 0;
    const confirmed = ["confirmed", "assigned", "in_progress", "completed"].includes(b.status);
    const group: Group | null = received > 0 ? (priceSet && num(f?.balance_due) <= 0.5 ? "paid" : "advance") : confirmed ? "unpaid" : null;
    if (!group) continue;
    const live = (b.payments as any[]).filter((p) => !p.voided_at);
    const last = live.at(-1)?.paid_on ?? "";
    groups[group].push({
      start: b.start_at, last,
      row: {
        id: b.id, href: `/admin/bookings/${b.id}`, name: b.guest_name, phone: b.guest_phone ?? null, reference: b.reference,
        status: b.status, statusLabel: BOOKING_STATUS_LABEL[b.status] ?? b.status, trip: whenLabel(b.start_at), tripFull: formatDateTime(b.start_at),
        total, paid: received - num(f?.refunded), balance: priceSet ? num(f?.balance_due) : 0, priceSet, tripDone: b.status === "completed",
        test: Boolean(b.is_test), lastPaid: last ? dayLabel(last) : null,
        history: (b.payments as any[]).map((p) => ({
          id: p.id, date: dayLabel(p.paid_on, false), kind: PAYMENT_KIND_LABEL[p.kind] ?? p.kind, mode: PAYMENT_MODE_LABEL[p.mode] ?? p.mode,
          amount: num(p.amount), refund: p.kind === "refund", voided: Boolean(p.voided_at), receipt: p.receipt_number ?? null, txn: p.reference ?? null,
        })),
      },
    });
  }
  // Most urgent first: finished trips with money owed, then the nearest trips; fully paid by latest payment.
  groups.advance.sort((a, b) => Number(b.row.tripDone) - Number(a.row.tripDone) || a.start.localeCompare(b.start));
  groups.unpaid.sort((a, b) => a.start.localeCompare(b.start));
  groups.paid.sort((a, b) => b.last.localeCompare(a.last));

  const sum = (g: Group, f: (r: CustomerMoneyRow) => number) => groups[g].reduce((s, x) => s + f(x.row), 0);
  const owedAfterAdvance = sum("advance", (r) => Math.max(0, r.balance));
  const unpaidTotal = sum("unpaid", (r) => r.total);
  const tabs = (
    <SegmentedTabs label="Payments" items={(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => ({
      href: v === "advance" ? "/admin/payments" : `/admin/payments?view=${v}`, label: VIEWS[v], count: v === "all" ? undefined : groups[v].length, active: view === v,
    }))} />
  );

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <PageTitle title="Payments" description="Who has paid an advance, who still owes, and who has paid in full. Payments are recorded on each booking." />
      {tabs}
      {view === "all" ? <AllPayments sp={sp} /> : (
        <>
          <StatStrip label="Customer payments" stats={[
            { label: "Advance paid", value: String(groups.advance.length), sub: `${rupees(owedAfterAdvance)} still to collect`, href: "/admin/payments" },
            { label: "No payment yet", value: String(groups.unpaid.length), sub: `${rupees(unpaidTotal)} due`, href: "/admin/payments?view=unpaid" },
            { label: "Fully paid", value: String(groups.paid.length), sub: `${rupees(sum("paid", (r) => r.paid))} received`, href: "/admin/payments?view=paid" },
            { label: "To collect", value: rupees(owedAfterAdvance + unpaidTotal), warn: owedAfterAdvance + unpaidTotal > 0, sub: "Balances and unpaid bookings" },
          ]} />
          <CustomerView view={view} sp={sp} rows={groups[view].map((x) => x.row)} />
        </>
      )}
    </div>
  );
}

function CustomerView({ view, sp, rows: all }: { view: Group; sp: Search; rows: CustomerMoneyRow[] }) {
  const term = sp.q?.trim().slice(0, 40).toLowerCase() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const matches = all.filter((r) => searchable(term, r.name, r.phone, r.reference));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const reset = view === "advance" ? "/admin/payments" : `/admin/payments?view=${view}`;
  const empty = {
    advance: "Nobody has an advance paid with a balance left.",
    unpaid: "Every confirmed booking has a payment.",
    paid: "No booking is fully paid yet.",
  }[view];
  return (
    <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
      <AdminFilterBar
        id={`filters-payments-${view}`}
        search={
          <label className="relative sm:min-w-56 sm:flex-1">
            <span className="sr-only">Search customers</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" defaultValue={sp.q} placeholder="Name, mobile or booking reference" className="h-10 rounded-xl bg-white pl-9" />
          </label>
        }
        actions={
          <>
            <FilterSubmitButton size="sm" className="h-10 rounded-xl">Search</FilterSubmitButton>
            <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted"><Link href={reset}><RotateCcw aria-hidden /> Reset</Link></Button>
          </>
        }
      >
        {view !== "advance" && <input type="hidden" name="view" value={view} />}
      </AdminFilterBar>
      {matches.length ? (
        <CustomerPaymentsList rows={matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} />
      ) : (
        <EmptyState icon={<Wallet />} title={term ? "No customer found" : empty} text={term ? "Try a different name, mobile or reference." : undefined}
          action={term ? <Link href={reset} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />
      )}
      <Pager page={page} pages={pages} total={matches.length} params={{ ...sp, view: view === "advance" ? undefined : view }} base="/admin/payments" />
    </div>
  );
}

/** Every payment received in a period: totals, type tabs with counts, search, and one row per payment with its receipt. */
async function AllPayments({ sp }: { sp: Search }) {
  const range = monthRange(sp.from, sp.to);
  const kind = PAYMENT_KINDS.some((k) => k.value === sp.kind) ? sp.kind : undefined;
  const mode = PAYMENT_MODES.some((m) => m.value === sp.mode) ? sp.mode : undefined;
  const term = sp.q?.trim().slice(0, 40).toLowerCase() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const all = await listPayments(range);

  const live = all.filter((p) => !p.voided_at);
  const total = (xs: any[]) => xs.reduce((s, p) => s + Number(p.amount), 0);
  const received = live.filter((p) => p.kind !== "refund");
  const refunded = live.filter((p) => p.kind === "refund");
  const inflow = total(received);
  const refunds = total(refunded);
  const byMode = PAYMENT_MODES.map((m) => [m.label, total(received.filter((p) => p.mode === m.value))] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const byKind: Record<string, number> = {};
  for (const p of all) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;

  const matches = all.filter((p) => (!kind || p.kind === kind) && (!mode || p.mode === mode)
    && searchable(term, p.receipt_number, p.reference, p.booking?.reference, p.booking?.guest_name));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const rows: PaymentRow[] = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => ({
    id: p.id, bookingHref: `/admin/bookings/${p.booking.id}`, name: p.booking.guest_name, phone: p.booking.guest_phone ?? null, reference: p.booking.reference,
    receipt: p.receipt_number ?? null, kind: p.kind, kindLabel: PAYMENT_KIND_LABEL[p.kind] ?? p.kind, refund: p.kind === "refund",
    mode: PAYMENT_MODE_LABEL[p.mode] ?? p.mode, txn: p.reference ?? null, notes: p.notes ?? null, amount: Number(p.amount),
    voided: Boolean(p.voided_at), voidReason: p.void_reason ?? null, date: dayLabel(p.paid_on), dateFull: dayLabel(p.paid_on, false), test: Boolean(p.booking.is_test),
  }));

  const params = { ...sp, ...range, view: "all" };
  const qs = (o: Record<string, string | undefined>) => `/admin/payments?${new URLSearchParams(Object.entries({ ...params, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const period = periodLabel(range);
  const filtered = Boolean(mode || term);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <>
      <StatStrip label={`Totals for ${period}`} stats={[
        { label: "Received", value: rupees(inflow), sub: received.length ? plural(received.length, "payment", "payments") : "Nothing yet" },
        { label: "Refunded", value: refunds ? `− ${rupees(refunds)}` : rupees(0), sub: refunded.length ? plural(refunded.length, "refund", "refunds") : "No refunds" },
        { label: "Net", value: rupees(inflow - refunds), sub: `Received less refunds, ${period}` },
        { label: "Top payment mode", value: byMode[0]?.[0] ?? "—", sub: byMode.length ? byMode.map(([k, v]) => `${k} ${rupees(v)}`).join(" · ") : "Nothing received yet" },
      ]} />

      <SegmentedTabs label="Payment type" items={[["", "All types", all.length] as const, ...PAYMENT_KINDS.map((k) => [k.value, k.label, byKind[k.value] ?? 0] as const)]
        .map(([v, l, n]) => ({ href: qs({ kind: v || undefined, page: undefined }), label: l, count: n, active: (kind ?? "") === v }))} />

      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
        <PeriodPresets range={range} href={(p) => qs({ from: p.from, to: p.to, page: undefined })} />
        <AdminFilterBar
          id="filters-payments"
          activeCount={[mode, sp.from, sp.to].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search payments</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Receipt, booking, name or UTR" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-40"><Select size="sm" name="mode" aria-label="Paid by" defaultValue={mode ?? ""} options={[{ value: "", label: "Paid by: Any" }, ...PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))]} /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={range.from} aria-label="From" placeholder="From" /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={range.to} aria-label="To" placeholder="To" /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted">
                <Link href={kind ? `/admin/payments?view=all&kind=${kind}` : "/admin/payments?view=all"}><RotateCcw aria-hidden /> Reset</Link>
              </Button>
            </>
          }
        >
          <input type="hidden" name="view" value="all" />
          {kind && <input type="hidden" name="kind" value={kind} />}
        </AdminFilterBar>

        {rows.length ? (
          <PaymentsList rows={rows} />
        ) : (
          <EmptyState icon={<Wallet />} title={`No payments for ${period}`}
            text={filtered ? "Try a different search or payment mode." : "Pick another period above. Payments are recorded on each booking."}
            action={filtered ? <Link href={qs({ mode: undefined, q: undefined, page: undefined })} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />
        )}

        <Pager page={page} pages={pages} total={matches.length} params={params} base="/admin/payments" />
      </div>
    </>
  );
}
