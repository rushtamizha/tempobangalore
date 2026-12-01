import Link from "next/link";
import { Handshake, RotateCcw, Search, Wallet } from "lucide-react";
import { dayLabel, EmptyState } from "@/components/admin/crm/list-bits";
import { PeriodPresets, periodLabel, StatStrip } from "@/components/admin/crm/money-bits";
import { RecordVendorPayment } from "@/components/admin/crm/vendor-payment-form";
import { VendorBalancesList, VendorPaymentsList, type VendorBalanceRow, type VendorPaymentRow } from "@/components/admin/crm/vendor-payments-list";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { Pager } from "@/components/admin/list-ui";
import { PageTitle, Panel, PanelLink } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Select } from "@/components/ui/select";
import { PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { listVendorPayments, monthRange, vendorBalances } from "@/modules/crm/server/lists";
import { PAYMENT_MODE_LABEL, rupees } from "@/modules/crm/shared";

export const metadata = { title: "Vendor payments" };

type Search = { from?: string; to?: string; vendor?: string; q?: string; page?: string };

/**
 * What each vendor is owed (all time) and the payments made to them in a period.
 * Recording a payment opens a sheet on the right; rows open quick views.
 */
export default async function VendorPaymentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin("vendors");
  const sp = await searchParams;
  const range = monthRange(sp.from, sp.to);
  const vendorId = sp.vendor && /^[0-9a-f-]{36}$/i.test(sp.vendor) ? sp.vendor : undefined;
  const term = sp.q?.trim().slice(0, 40).toLowerCase() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const [balances, payments] = await Promise.all([vendorBalances(), listVendorPayments(range)]);

  const params = { ...sp, ...range };
  const qs = (o: Record<string, string | undefined>) => `/admin/vendor-payments?${new URLSearchParams(Object.entries({ ...params, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const period = periodLabel(range);
  const due = balances.filter((v) => v.balance > 0.5);
  const owed = due.reduce((s, v) => s + v.balance, 0);
  const live = payments.filter((p) => !p.voided_at);
  const paid = live.reduce((s, p) => s + Number(p.amount), 0);
  const active = balances.filter((v) => v.is_active);
  const vendorName = vendorId ? balances.find((v) => v.id === vendorId)?.name ?? "vendor" : null;

  const balanceRows: VendorBalanceRow[] = balances.map((v) => ({
    id: v.id, name: v.name, phone: v.phone ?? null, active: Boolean(v.is_active), trips: v.trips, owed: v.owed, paid: v.paid, balance: v.balance,
    paymentsHref: qs({ vendor: v.id, page: undefined, q: undefined }), vendorHref: `/admin/vendors/${v.id}`,
  }));

  const matches = payments.filter((p) => (!vendorId || p.vendor?.id === vendorId)
    && (!term || [p.vendor?.name, p.booking?.reference, p.booking?.guest_name, p.reference, p.notes].some((x) => String(x ?? "").toLowerCase().includes(term))));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const rows: VendorPaymentRow[] = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => ({
    id: p.id, vendor: p.vendor?.name ?? "Vendor", vendorPhone: p.vendor?.phone ?? null,
    paymentsHref: p.vendor ? qs({ vendor: p.vendor.id, page: undefined, q: undefined }) : null, vendorHref: p.vendor ? `/admin/vendors/${p.vendor.id}` : null,
    date: dayLabel(p.paid_on), dateFull: dayLabel(p.paid_on, false),
    booking: p.booking?.reference ?? null, bookingHref: p.booking ? `/admin/bookings/${p.booking.id}` : null, guest: p.booking?.guest_name ?? null,
    mode: PAYMENT_MODE_LABEL[p.mode] ?? p.mode, txn: p.reference ?? null, notes: p.notes ?? null, amount: Number(p.amount),
    voided: Boolean(p.voided_at), voidReason: p.void_reason ?? null,
  }));
  const filtered = Boolean(vendorId || term);

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <PageTitle title="Vendor payments" description="What each vendor is owed for trips, and what you have paid them."
        actions={<RecordVendorPayment vendors={active.map((v) => ({ id: v.id, name: v.name }))} />} />

      <StatStrip label="Vendor totals" stats={[
        { label: "Balance due", value: rupees(owed), warn: owed > 0, sub: due.length ? `${due.length} ${due.length === 1 ? "vendor" : "vendors"} to pay` : "All settled" },
        { label: "Paid", value: rupees(paid), sub: period },
        { label: "Vendors", value: String(balances.length), sub: `${active.length} active` },
      ]} />

      <Panel title="What each vendor is owed" description="All trips so far, less what you have paid." bodyClassName="p-0 sm:p-0">
        {balanceRows.length
          ? <VendorBalancesList rows={balanceRows} vendors={active.map((v) => ({ id: v.id, name: v.name }))} />
          : <EmptyState icon={<Handshake />} title="No vendors yet" text="Add them under Accounts → Vendors." />}
      </Panel>

      <Panel title={vendorName ? `Payments to ${vendorName}` : "Payments"} description={period}
        action={vendorId ? <PanelLink href={qs({ vendor: undefined, page: undefined })}>Show all vendors</PanelLink> : undefined} bodyClassName="p-0 sm:p-0">
        <PeriodPresets range={range} href={(p) => qs({ from: p.from, to: p.to, page: undefined })} />
        <AdminFilterBar
          id="filters-vendor-payments"
          activeCount={[vendorId, sp.from, sp.to].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search vendor payments</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Vendor, booking, reference or note" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-44"><Select size="sm" name="vendor" aria-label="Vendor" defaultValue={vendorId ?? ""} options={[{ value: "", label: "Vendor: All" }, ...balances.map((v) => ({ value: v.id, label: v.name }))]} /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={range.from} aria-label="From" placeholder="From" /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={range.to} aria-label="To" placeholder="To" /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted"><Link href="/admin/vendor-payments"><RotateCcw aria-hidden /> Reset</Link></Button>
            </>
          }
        />

        {rows.length ? (
          <VendorPaymentsList rows={rows} />
        ) : (
          <EmptyState icon={<Wallet />} title={`No vendor payments for ${period}`}
            text={filtered ? "Try a different vendor or search." : "Pick another period above, or record a payment."}
            action={filtered ? <Link href={qs({ vendor: undefined, q: undefined, page: undefined })} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />
        )}

        <Pager page={page} pages={pages} total={matches.length} params={params} base="/admin/vendor-payments" />
      </Panel>
    </div>
  );
}
