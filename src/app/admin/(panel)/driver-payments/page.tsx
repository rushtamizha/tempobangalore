import Link from "next/link";
import { IdCard, Plus, RotateCcw, Search, Wallet } from "lucide-react";
import { DriverPaymentsList, DriversList, RecordDriverPayment, type DriverOption, type DriverPaymentRow, type DriverRow } from "@/components/admin/crm/driver-payments-ui";
import { dayLabel, EmptyState, whenLabel } from "@/components/admin/crm/list-bits";
import { PeriodPresets, periodLabel, StatStrip } from "@/components/admin/crm/money-bits";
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
import { driverSummaries, listDriverPayments, monthRange } from "@/modules/crm/server/lists";
import { PAYMENT_MODE_LABEL, rupees } from "@/modules/crm/shared";

export const metadata = { title: "Driver payments" };

type Search = { from?: string; to?: string; driver?: string; q?: string; page?: string };

/**
 * Payments to our own drivers: each driver's trips and pay for the period, and the payments themselves.
 * Recording a payment opens a sheet; a payment for a trip counts in that trip's profit.
 */
export default async function DriverPaymentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin("vendors");
  const sp = await searchParams;
  const range = monthRange(sp.from, sp.to);
  const driverId = sp.driver && /^[0-9a-f-]{36}$/i.test(sp.driver) ? sp.driver : undefined;
  const term = sp.q?.trim().slice(0, 40).toLowerCase() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const [drivers, payments] = await Promise.all([driverSummaries(range), listDriverPayments(range)]);

  const params = { ...sp, ...range };
  const qs = (o: Record<string, string | undefined>) => `/admin/driver-payments?${new URLSearchParams(Object.entries({ ...params, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const period = periodLabel(range);
  const live = payments.filter((p) => !p.voided_at);
  const paid = live.reduce((s, p) => s + Number(p.amount), 0);
  const active = drivers.filter((d) => d.is_active);
  const drove = drivers.filter((d) => d.tripsInPeriod > 0).length;
  const driverName = driverId ? drivers.find((d) => d.id === driverId)?.full_name ?? "driver" : null;

  const options: DriverOption[] = active.map((d) => ({
    id: d.id, name: d.full_name,
    trips: d.recentTrips.map((t: { id: string; reference: string; guest: string; start: string }) => ({ id: t.id, label: `${t.reference} · ${t.guest} · ${whenLabel(t.start)}` })),
  }));
  const rows: DriverRow[] = drivers.map((d) => ({
    id: d.id, name: d.full_name, phone: d.phone ?? null, active: Boolean(d.is_active), license: d.license_no ?? null,
    tripsInPeriod: d.tripsInPeriod, tripsTotal: d.tripsTotal, paidInPeriod: d.paidInPeriod, paidTotal: d.paidTotal,
    lastPaid: d.lastPaid ? dayLabel(d.lastPaid, false) : null, paymentsHref: qs({ driver: d.id, page: undefined, q: undefined }), driverHref: `/admin/drivers/${d.id}`,
  }));

  const matches = payments.filter((p) => (!driverId || p.driver?.id === driverId)
    && (!term || [p.driver?.full_name, p.booking?.reference, p.booking?.guest_name, p.reference, p.notes].some((x) => String(x ?? "").toLowerCase().includes(term))));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const list: DriverPaymentRow[] = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => ({
    id: p.id, driver: p.driver?.full_name ?? "Driver", driverPhone: p.driver?.phone ?? null,
    paymentsHref: p.driver ? qs({ driver: p.driver.id, page: undefined, q: undefined }) : null, driverHref: p.driver ? `/admin/drivers/${p.driver.id}` : null,
    date: dayLabel(p.paid_on), dateFull: dayLabel(p.paid_on, false),
    booking: p.booking?.reference ?? null, bookingHref: p.booking ? `/admin/bookings/${p.booking.id}` : null, guest: p.booking?.guest_name ?? null,
    mode: PAYMENT_MODE_LABEL[p.mode] ?? p.mode, txn: p.reference ?? null, notes: p.notes ?? null, amount: Number(p.amount),
    voided: Boolean(p.voided_at), voidReason: p.void_reason ?? null,
  }));
  const filtered = Boolean(driverId || term);

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <PageTitle title="Driver payments" description="Pay your own drivers, for one trip or for a period. Vendors pay their own drivers."
        actions={<>
          <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><Link href="/admin/drivers/new"><Plus aria-hidden /> Add driver</Link></Button>
          <RecordDriverPayment drivers={options} />
        </>} />

      <StatStrip label="Driver totals" stats={[
        { label: "Paid", value: rupees(paid), sub: period },
        { label: "Payments", value: String(live.length), sub: payments.length > live.length ? `${payments.length - live.length} voided` : "In this period" },
        { label: "Drivers", value: String(active.length), sub: drove ? `${drove} drove trips in this period` : "No trips in this period" },
      ]} />

      <Panel title="Drivers" description={`Your own drivers, with trips and pay for ${period}.`} bodyClassName="p-0 sm:p-0">
        {rows.length
          ? <DriversList rows={rows} drivers={options} period={period} />
          : <EmptyState icon={<IdCard />} title="No drivers yet" text="Add your own drivers: friends or anyone willing to drive your vehicles."
              action={<Button asChild size="sm" className="mt-4"><Link href="/admin/drivers/new"><Plus aria-hidden /> Add driver</Link></Button>} />}
      </Panel>

      <Panel title={driverName ? `Payments to ${driverName}` : "Payments"} description={period}
        action={driverId ? <PanelLink href={qs({ driver: undefined, page: undefined })}>Show all drivers</PanelLink> : undefined} bodyClassName="p-0 sm:p-0">
        <PeriodPresets range={range} href={(p) => qs({ from: p.from, to: p.to, page: undefined })} />
        <AdminFilterBar
          id="filters-driver-payments"
          activeCount={[driverId, sp.from, sp.to].filter(Boolean).length}
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search driver payments</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Driver, booking, reference or note" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          filters={
            <>
              <div className="min-w-0 sm:w-44"><Select size="sm" name="driver" aria-label="Driver" defaultValue={driverId ?? ""} options={[{ value: "", label: "Driver: All" }, ...drivers.map((d) => ({ value: d.id, label: d.full_name }))]} /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={range.from} aria-label="From" placeholder="From" /></div>
              <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={range.to} aria-label="To" placeholder="To" /></div>
            </>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted"><Link href="/admin/driver-payments"><RotateCcw aria-hidden /> Reset</Link></Button>
            </>
          }
        />
        {list.length ? <DriverPaymentsList rows={list} /> : (
          <EmptyState icon={<Wallet />} title={`No driver payments for ${period}`}
            text={filtered ? "Try a different driver or search." : "Pick another period above, or record a payment."}
            action={filtered ? <Link href={qs({ driver: undefined, q: undefined, page: undefined })} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />
        )}
        <Pager page={page} pages={pages} total={matches.length} params={params} base="/admin/driver-payments" />
      </Panel>
    </div>
  );
}
