import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { BadgeIndianRupee, CalendarCheck, CalendarClock, CarFront, MessageCircle, Phone, Route, Wallet } from "lucide-react";
import { ResendButton } from "@/components/admin/booking-actions";
import { BookingForm, type BookingFormValue } from "@/components/admin/crm/booking-form";
import { CrewPanel, ProgressCard, PropertyGrid, SummaryStrip } from "@/components/admin/crm/booking-overview";
import { ChargesPanel, DocumentsPanel, MoneyPanel, PaymentsPanel, VendorPaymentsPanel } from "@/components/admin/crm/booking-panels";
import { BookingStatusActions } from "@/components/admin/crm/booking-status-actions";
import { routeOf as listRoute, whenLabel } from "@/components/admin/crm/list-bits";
import { QuotationButton, type QuickQuotationProps } from "@/components/admin/crm/quick-quotation";
import { BookingFlow, type FlowContext, type FlowStep } from "@/components/admin/crm/booking-flow";
import { RecordProvider, RecordTabs } from "@/components/admin/crm/record-tabs";
import { TasksPanel } from "@/components/admin/crm/tasks-panel";
import { statusTone } from "@/components/admin/status-tone";
import { Panel, Plate, RecordHeader } from "@/components/admin/ui";
import { FareBreakdown } from "@/components/booking/fare-breakdown";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { formatDate, formatDateTime } from "@/lib/utils";
import { serviceClient } from "@/lib/supabase/admin";
import { bookingImpact } from "@/modules/admin/in-use";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { describeJourney } from "@/modules/bookings/describe";
import { journeySchema, type Journey } from "@/modules/bookings/schemas";
import { quoteAll } from "@/modules/bookings/service";
import { getFleet, getSettings } from "@/modules/content/queries";
import { getBillingSettings } from "@/modules/crm/server/billing";
import { tripDays } from "@/modules/crm/documents/model";
import { FLOW_NEXT } from "@/modules/crm/stages";
import { getBookingWorkspace } from "@/modules/crm/server/bookings";
import { invoiceOptionsFor } from "@/modules/crm/server/invoicing";
import {
  BOOKING_STATUS_LABEL, SERVICE_LABEL, SOURCE_LABEL, isoToIst, quotationNote, rupees, stageProgress, whatsappLink, type ServiceType,
} from "@/modules/crm/shared";
import type { FareResult } from "@/modules/fares/engine";

export const metadata = { title: "Booking" };

const TABS = ["overview", "details", "money", "documents", "activity"];
/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON from the website */
const place = (p: any) => (p && typeof p === "object" && "label" in p ? String(p.label) : "");
/** Route for the summary: where the trip goes, with where it starts underneath. */
function routeOf(j: any, pickupAddress: string): { value: string; sub?: string } {
  if (!j) return { value: pickupAddress };
  if (j.tripType === "airport") {
    const airport = [j.airportCode, j.terminal].filter(Boolean).join(" ");
    const city = place(j.location) || pickupAddress;
    return j.direction === "drop" ? { value: `To ${airport}`, sub: `from ${city}` } : { value: `From ${airport}`, sub: `to ${city}` };
  }
  if (j.tripType === "local") {
    const [h, k] = String(j.packageKey ?? "").split("-");
    return { value: h ? `Local, ${h} hrs / ${k} km` : "Local rental", sub: place(j.pickup) || pickupAddress };
  }
  const to = place(j.destination);
  return to ? { value: to, sub: `from ${place(j.pickup) || pickupAddress}` } : { value: place(j.pickup) || pickupAddress };
}
/**
 * Trip details the customer already gave on the website, shown in the Details form until the team saves its own.
 * The same fallbacks the printed documents use, so the form shows what the invoice and voucher print.
 */
function detailsFromJourney(service: ServiceType, j: any): Record<string, string> {
  if (!j || typeof j !== "object") return {};
  if (service === "round_trip") return place(j.destination) ? { route: place(j.destination) } : {};
  if (service === "local") {
    const [h, k] = String(j.packageKey ?? "").split("-");
    return h && k ? { packageName: `${h} hrs / ${k} km` } : {};
  }
  if (service === "airport" && j.direction !== "drop") return place(j.location) ? { dropAddress: place(j.location) } : {};
  return {};
}
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
/* eslint-enable @typescript-eslint/no-explicit-any */

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const admin = await requireAdmin("crm");
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const w = await getBookingWorkspace(id, admin.role);
  if (!w) notFound();
  const canDelete = can(admin.role, "system");
  const [invoiceOptions, { site }, billing, deleteImpact] = await Promise.all([
    w.can.billing ? invoiceOptionsFor([id]).then((o) => o.get(id)) : Promise.resolve(undefined),
    getSettings(),
    getBillingSettings(),
    canDelete ? bookingImpact(id) : Promise.resolve(null),
  ]);
  const b = w.booking;
  const lead = b.lead as { id: string; full_name: string; phone: string; email: string | null; booking_count: number; company: string | null; gstin: string | null };
  const model = b.model as { name: string; seats: number };
  const events = [...(b.events as { id: number; from_status: string | null; to_status: string; note: string | null; created_at: string; actor_email: string | null }[])].sort((x, y) => y.id - x.id);
  const fare = (b.fare_snapshot as { fare: FareResult; capturedAt: string } | null)?.fare;
  const service = (b.service_type ?? b.trip_type) as ServiceType;
  const issued = (k: string) => w.documents.some((d) => d.kind === k && d.status === "issued");
  const stages = stageProgress({
    hasEnquiry: Boolean(b.enquiry_id), followedUp: Boolean(b.enquiry_id) && (Boolean(b.quotation_id) || b.status !== "pending_confirmation"),
    hasQuotation: Boolean(b.quotation_id), status: b.status, hasProforma: issued("proforma") || w.payments.some((p) => p.kind === "advance" && !p.voided_at),
    hasVoucher: Boolean(b.voucher_token), hasVendor: Boolean(b.vendor_id), hasVehicleAndDriver: Boolean((b.vehicle_id || b.vehicle_reg) && b.driver_name),
    balanceDue: w.money.balanceDue, vendorBalance: w.money.vendorBalance ?? 0, settled: Boolean(b.settled_at),
  });
  // What the customer already gave us fills the Details form until a saved value replaces it: how many travel (the
  // website's passenger list, else their enquiry), their name for the invoice and the trip details documents print.
  const passengerList = (b.passengers as { full_name: string }[] | null) ?? [];
  let enquiryPassengers: number | null = null;
  if (b.passenger_count == null && !passengerList.length && b.enquiry_id) {
    const { data: enq } = await serviceClient().from("enquiries").select("passenger_count").eq("id", b.enquiry_id).maybeSingle();
    enquiryPassengers = (enq?.passenger_count as number | null | undefined) ?? null;
  }
  const savedDetails = Object.fromEntries(Object.entries((b.trip_details ?? {}) as Record<string, unknown>)
    .filter(([, val]) => String(val ?? "").trim() !== "").map(([k, val]) => [k, String(val)]));
  const initial: BookingFormValue = {
    serviceType: service, passengerCount: b.passenger_count ?? (passengerList.length || enquiryPassengers || null), customerTotal: b.customer_total != null ? Number(b.customer_total) : null,
    billingName: b.billing_name ?? lead.full_name ?? "", billingCompany: b.billing_company ?? (lead.company ?? ""), billingAddress: b.billing_address ?? (b.lead?.billing_address ?? ""),
    billingGstin: b.billing_gstin ?? (lead.gstin ?? ""), billingState: b.billing_state ?? (b.lead?.state ?? ""), billingStateCode: b.billing_state_code ?? (b.lead?.state_code ?? ""),
    saveToCustomer: true, tripDetails: { ...detailsFromJourney(service, b.journey), ...savedDetails },
    vendorId: b.vendor_id ?? null, vendorCost: b.vendor_cost != null ? Number(b.vendor_cost) : null,
    vehicleId: b.vehicle_id ?? null, vehicleReg: b.vehicle_reg ?? "", driverId: b.driver_id ?? null, driverName: b.driver_name ?? "", driverPhone: b.driver_phone ?? "",
    startKm: b.start_km ?? null, endKm: b.end_km ?? null, startedAt: isoToIst(b.trip_started_at), endedAt: isoToIst(b.trip_ended_at), internalNotes: b.internal_notes ?? "",
  };

  const days = tripDays(b.start_at, b.end_at);
  const reg = b.vehicle?.registration_no || b.vehicle_reg;
  const priceSet = b.customer_total != null || fare?.kind === "priced";
  const closedNote = b.status === "cancelled" || b.status === "declined"
    ? `${b.status === "cancelled" ? "Cancelled" : "Declined"}${b.cancelled_at ? ` on ${formatDateTime(b.cancelled_at)}` : ""}${b.cancellation_reason ? `: ${b.cancellation_reason}` : ""}${Number(b.cancellation_charge) > 0 ? `. Cancellation charge ${rupees(b.cancellation_charge)}.` : ""}`
    : undefined;
  const links = [
    ...(b.enquiry_id ? [{ href: `/admin/enquiries/${b.enquiry_id}`, label: "Open the enquiry" }] : []),
    ...(b.quotation ? [{ href: `/admin/quotations/${b.quotation.id}`, label: `Open quotation ${b.quotation.number}` }] : []),
    { href: `/admin/customers/${lead.id}`, label: "Open the customer" },
  ];
  const journeyRows = describeJourney(b.journey as Journey).filter(([k]) => k !== "Trip");
  // Trip details for the WhatsApp message to the vendor and the driver (plain lines, no prices).
  const share = {
    reference: b.reference,
    guest: `${lead.full_name}, ${b.guest_phone}`,
    lines: [
      `${SERVICE_LABEL[service]}, ${model.name}`,
      `Pickup: ${formatDateTime(b.start_at)}`,
      `Pickup address: ${b.pickup_address}`,
      ...journeyRows.filter(([k]) => k === "To").map(([, val]) => `To: ${val}`),
      ...(b.trip_type === "round_trip" ? [`Return: ${formatDateTime(b.end_at)}`] : []),
      ...(b.passenger_count ? [`Passengers: ${b.passenger_count}`] : []),
    ],
  };
  const route = routeOf(b.journey, b.pickup_address);

  // The booking's next step, in the order of the 13 steps. One blue button at the top runs it the way Create quotation
  // does: a dialog for the step, then a "done" panel with what goes to the customer. Money steps need billing rights,
  // paying out needs vendor rights and closing needs finance rights; the trip steps are for everyone.
  const m = w.money;
  const paidIn = m.received - m.refunded;
  const billable = w.can.billing;
  const uninvoiced = invoiceOptions?.payments.length ?? 0;
  const finalInvoiced = w.documents.some((d) => d.kind === "invoice" && d.status === "issued" && (d.purpose ?? "final") === "final");
  // No final invoice is needed when earlier invoices already cover the whole price.
  const finalNeeded = !finalInvoiced && (invoiceOptions?.final.total ?? 1) > 0.5;
  const st = b.status as string;
  const assignStep: FlowStep = {
    key: "assign",
    current: {
      vendorId: initial.vendorId, vendorCost: initial.vendorCost, vehicleId: initial.vehicleId, vehicleReg: initial.vehicleReg,
      driverId: initial.driverId, driverName: initial.driverName, driverPhone: initial.driverPhone,
    },
  };
  const advanceStep: FlowStep | null = !billable ? null
    : uninvoiced > 0 && !finalInvoiced ? { key: "advance_invoice" }
    : paidIn <= 0.5 ? { key: "advance", total: m.expectedTotal }
    : null;
  let main: FlowStep | null = null;
  let side: FlowStep | null = null;
  if (b.settled_at) {
    // Settled: nothing left to do.
  } else if (st === "pending_confirmation") {
    if (b.quotation) main = advanceStep;
  } else if (st === "confirmed") {
    // The advance comes first. For a customer who pays nothing up front, Assign vehicle waits beside it.
    if (advanceStep) { main = advanceStep; side = assignStep; } else main = assignStep;
  } else if (st === "assigned") {
    main = { key: "start", startKm: b.start_km ?? null };
  } else if (st === "in_progress") {
    main = {
      key: "complete", startKm: b.start_km ?? null, hasVendor: Boolean(b.vendor_id), local: service === "local",
      extraKmRate: fare?.kind === "priced" ? fare.extraKmRate : null, extraHourRate: fare?.kind === "priced" ? fare.extraHourRate : null,
    };
  } else if (st === "completed") {
    const vendorOwed = (m.vendorBalance ?? 0) > 0.5;
    if (billable && finalNeeded) main = { key: "final_invoice" };
    else if (billable && m.balanceDue > 0.5) main = { key: "balance", due: m.balanceDue };
    else if (w.can.vendors && b.vendor && vendorOwed) main = { key: "pay_vendor", vendorId: b.vendor.id, vendorName: b.vendor.name, owed: m.vendorPayable ?? 0, paid: m.vendorPaid ?? 0 };
    else if (w.can.finance && m.balanceDue <= 0.5 && !vendorOwed) {
      main = { key: "close", profit: m.profit ?? null, revenue: m.revenue ?? null, costs: m.revenue != null && m.profit != null ? m.revenue - m.profit : null };
    }
    // Our own driver's pay is optional (some are on a salary), so it waits beside the main step until something is paid.
    if (w.can.vendors && !b.vendor_id && b.driver_id && !m.driverPaid) {
      const owed = w.driverPrices.find((p) => p.driverId === b.driver_id && p.vehicleId === b.vehicle_id)?.cost ?? null;
      side = { key: "pay_driver", driverId: b.driver_id, driverName: b.driver_name || "Driver", owed };
    }
  }

  // While the booking is a request: Create quotation, then Send quotation, plain once the advance step takes over.
  // A booking confirmed without one (taken by phone and marked confirmed) can still get one until the trip starts:
  // a plain Create quotation beside the next step, gone once the quotation exists.
  let quotationButton: ReactNode = null;
  if (st === "pending_confirmation" || st === "confirmed" || st === "assigned") {
    const quotation = b.quotation as { id: string; number: string | null } | null;
    const confirmed = st !== "pending_confirmation";
    const fleet = await getFleet();
    // Website fares fill the form, so they are only worked out while a quotation can still be made.
    const fares = new Map<string, number>();
    const parsed = quotation ? null : journeySchema.safeParse(b.journey);
    if (parsed?.success) {
      try {
        const { results } = await quoteAll(parsed.data);
        for (const r of results) if (r.fare.kind === "priced") fares.set(r.model.id, billing.gstRegistered ? r.fare.taxableAmount : r.fare.total);
      } catch (err) {
        console.error("Website fares unavailable", err instanceof Error ? err.message : err);
      }
    }
    // A price agreed when the booking was added includes GST; the quotation's lines are before GST.
    const agreed = b.customer_total != null ? Number(b.customer_total) : null;
    const quote: QuickQuotationProps = {
      target: { kind: "booking", id: b.id },
      vehicles: fleet.models.filter((vm) => vm.availability !== "hidden").map((vm) => ({ id: vm.id, name: vm.name, seats: vm.seats, fare: fares.get(vm.id) ?? null })),
      defaultVehicleId: b.model_id,
      serviceLabel: SERVICE_LABEL[service],
      trip: [
        [SERVICE_LABEL[service], listRoute(b.journey)].filter(Boolean).join(" · "),
        `${whenLabel(b.start_at)}${b.trip_type === "round_trip" ? ` to ${whenLabel(b.end_at)}` : ""}`,
        b.passenger_count ? `${b.passenger_count} people` : "",
        agreed != null ? `Agreed price ${rupees(agreed)}${billing.gstRegistered ? " including GST" : ""}` : "",
      ].filter(Boolean),
      gst: { registered: billing.gstRegistered, rate: billing.gstRate },
      validDays: billing.quoteValidDays || 7,
      // An agreed price may cover the extras, so only a fresh price starts with the note about them.
      notes: agreed == null ? quotationNote(service) : "",
      terms: billing.quotationTerms,
      canSaveTerms: can(admin.role, "system"),
      agreedPrice: agreed == null ? null : billing.gstRegistered ? Math.round((agreed / (1 + billing.gstRate / 100)) * 100) / 100 : agreed,
      confirmed,
    };
    quotationButton = (
      <QuotationButton quotation={quotation ? { id: quotation.id, number: quotation.number ?? "draft" } : null} quote={quote}
        secondary={confirmed || (Boolean(quotation) && main !== null)} createOnly={confirmed} />
    );
  }

  const flowCtx: FlowContext = {
    bookingId: b.id, reference: b.reference, customer: { name: lead.full_name, phone: b.guest_phone }, siteName: site.name,
    upi: { id: billing.bank?.upiId ?? "", name: billing.bank?.accountName || site.name },
    canVendors: w.can.vendors, vehicles: w.vehicles, drivers: w.drivers, vendors: w.vendors, vendorPrices: w.vendorPrices, driverPrices: w.driverPrices,
    trip: share,
  };
  // The vendor's WhatsApp number for the Overview's Send trip button, else their phone.
  const vendorPhone: string = b.vendor ? w.vendors.find((x) => x.id === b.vendor!.id)?.whatsapp || b.vendor.phone || "" : "";
  // Always rendered in the same places, so a step's dialog stays open on its "done" panel while the page refreshes.
  const next = (
    <>
      {quotationButton}
      <BookingFlow step={side} ctx={flowCtx} secondary />
      <BookingFlow step={main} ctx={flowCtx} />
    </>
  );
  // Status changes the steps make themselves get no status button of their own.
  const flowMoves = st === "confirmed" ? ["assigned"] : st === "assigned" ? ["in_progress", "completed"] : st === "in_progress" ? ["completed"] : [];
  const flowNext = main ? FLOW_NEXT[main.key] : st === "pending_confirmation" && !b.quotation ? FLOW_NEXT.quotation : undefined;

  const overview = (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4 sm:space-y-6">
        <Panel title="Trip">
          <PropertyGrid items={[
            { label: "Service", value: SERVICE_LABEL[service] },
            { label: "Vehicle type", value: model.name },
            ...journeyRows.map(([label, value]) => ({ label, value, wide: value.length > 32 })),
            ...(b.status !== "pending_confirmation" || b.end_at ? [{ label: b.trip_type === "round_trip" ? "Trip length" : "Trip ends", value: b.trip_type === "round_trip" ? `${days} day${days > 1 ? "s" : ""}` : formatDateTime(b.end_at) }] : []),
            ...(b.passenger_count ? [{ label: "Passengers", value: String(b.passenger_count) }] : []),
            { label: "Pickup address", value: b.pickup_address, wide: true },
          ]} />
        </Panel>
        <Panel title="Customer" action={
          <div className="flex gap-1.5">
            <a href={`tel:${b.guest_phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Phone className="size-4" aria-hidden /> Call</a>
            <a href={whatsappLink(b.guest_phone, `Hi ${lead.full_name}, about your booking ${b.reference}: `)} target="_blank" rel="noopener" className={buttonVariants({ variant: "success", size: "sm" })}><MessageCircle className="size-4" aria-hidden /> WhatsApp</a>
          </div>
        }>
          <PropertyGrid items={[
            { label: "Name", value: <Link href={`/admin/customers/${lead.id}`} className="text-brand-700 hover:underline">{lead.full_name}</Link> },
            { label: "Mobile", value: b.guest_phone },
            { label: "Email", value: b.contact_email || <span className="text-muted">Not given</span>, wide: (b.contact_email ?? "").length > 28 },
            { label: "Bookings with us", value: String(lead.booking_count) },
            ...(b.billing_company || lead.company ? [{ label: "Company", value: b.billing_company || lead.company }] : []),
            ...(b.billing_gstin || lead.gstin ? [{ label: "GSTIN", value: b.billing_gstin || lead.gstin }] : []),
            ...(b.notes ? [{ label: "Notes from the customer", value: <span className="block rounded-lg bg-surface px-3 py-2 font-normal">{b.notes}</span>, wide: true }] : []),
          ]} />
        </Panel>
        <CrewPanel vehicle={reg} model={model.name} trip={share}
          driver={b.driver_name ? { name: b.driver_name, phone: b.driver_phone ?? "" } : null}
          vendor={w.can.vendors && b.vendor ? { name: b.vendor.name, phone: vendorPhone } : null} />
        {fare?.kind === "priced" && (
          <Panel title="Website fare" description="Worked out when the customer booked. Later tariff changes don't alter it.">
            <FareBreakdown fare={fare} />
          </Panel>
        )}
      </div>
      <div className="min-w-0 space-y-4 sm:space-y-6">
        <MoneyPanel bookingId={b.id} money={w.money} status={b.status} settledAt={b.settled_at} canFinance={w.can.finance} priceSet={priceSet} />
        <TasksPanel tasks={w.tasks} staff={w.staff} bookingId={b.id} />
      </div>
    </div>
  );

  const money = (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-2">
      <PaymentsPanel bookingId={b.id} payments={w.payments} canBilling={w.can.billing} balanceDue={w.money.balanceDue} documents={w.documents} />
      {w.can.vendors && (b.vendor
        ? <VendorPaymentsPanel bookingId={b.id} vendorId={b.vendor.id} vendorName={b.vendor.name} payments={w.vendorPayments} balance={w.money.vendorBalance ?? 0} />
        : <Panel title="Vendor payments"><p className="text-sm text-muted">No vendor on this booking. Choose one under Details to track what we owe them.</p></Panel>)}
      <div className="min-w-0 xl:col-span-2">
        <ChargesPanel bookingId={b.id} charges={w.charges} canVendors={w.can.vendors} closed={b.status === "declined" || Boolean(b.settled_at)} />
      </div>
    </div>
  );

  const activity = (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-2">
      <Panel title="History" description="Every status change, newest first.">
        <ol className="relative space-y-5 border-l border-line pl-5">
          {events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute top-1 -left-[25px] size-2.5 rounded-full bg-brand-500 ring-4 ring-white" aria-hidden />
              <p className="text-sm font-semibold text-ink">{e.from_status ? `${BOOKING_STATUS_LABEL[e.from_status]} → ` : ""}{BOOKING_STATUS_LABEL[e.to_status]}</p>
              <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">{formatDateTime(e.created_at)} · {e.actor_email ?? (e.from_status ? "Team" : "Customer, on the website")}</p>
              {e.note && <p className="mt-1.5 rounded-lg bg-surface px-3 py-2 text-sm text-ink/80">{e.note}</p>}
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Emails" description="Sent to the customer about this booking.">
        {w.emails.length ? (
          <ul className="divide-y divide-line text-sm">
            {w.emails.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate font-medium">{e.subject}</p>
                  <p className="text-xs text-muted [overflow-wrap:anywhere]">{e.to_email} · {formatDateTime(e.created_at)}{e.last_error ? ` · ${e.last_error}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={e.status === "sent" ? "green" : e.status === "queued" || e.status === "sending" ? "brand" : "red"}>{e.status === "sent" ? "Sent" : e.status === "queued" || e.status === "sending" ? "Sending" : "Failed"}</Badge>
                  <ResendButton emailId={e.id} />
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No emails yet.</p>}
      </Panel>
    </div>
  );

  return (
    <RecordProvider tabs={TABS} initialTab={tab}>
      <div className="max-w-6xl space-y-4 sm:space-y-5">
        <RecordHeader back={{ href: "/admin/bookings", label: "Bookings" }} title={b.reference} mono
          status={{ tone: statusTone(b.status), label: b.status === "pending_confirmation" && !b.quotation_id ? "New" : BOOKING_STATUS_LABEL[b.status] }}
          badges={<>{b.is_test && <Badge tone="amber">Test booking</Badge>}{b.settled_at && <Badge tone="green">Settled</Badge>}</>}
          subtitle={<>{SERVICE_LABEL[service]} · {model.name} · {lead.full_name}<span className="hidden sm:inline"> · Booked {formatDate(b.created_at)}{b.source ? ` via ${(SOURCE_LABEL[b.source] ?? b.source).toLowerCase()}` : ""}</span></>}
          actions={<BookingStatusActions bookingId={b.id} reference={b.reference} status={b.status} hasEmail={Boolean(b.contact_email)} links={links}
            next={next} lead={Boolean(quotationButton || main)} hide={flowMoves} canDelete={canDelete} deleteImpact={deleteImpact} />} />

        <SummaryStrip items={[
          { icon: CalendarClock, label: b.trip_type === "airport" && (b.journey as { direction?: string })?.direction === "pickup" ? "Flight arrival" : "Pickup", value: day(b.start_at), sub: time(b.start_at) },
          { icon: CalendarCheck, label: b.trip_type === "round_trip" ? "Return" : "Ends", value: day(b.end_at), sub: `${time(b.end_at)}${b.trip_type === "round_trip" ? ` · ${days} day${days > 1 ? "s" : ""}` : ""}` },
          { icon: Route, label: "Route", ...route },
          { icon: CarFront, label: "Vehicle and driver", value: reg ? <Plate>{reg}</Plate> : "Not assigned", sub: b.driver_name || model.name, tone: reg ? undefined : "warn" },
          { icon: Wallet, label: "Customer pays", value: priceSet ? rupees(w.money.expectedTotal) : "Price not set", sub: `Received ${rupees(w.money.received - w.money.refunded)}`, tone: priceSet ? undefined : "warn" },
          w.money.profit !== undefined && (b.status === "completed" || b.settled_at)
            ? { icon: BadgeIndianRupee, label: "Profit", value: rupees(w.money.profit), sub: `Balance ${rupees(w.money.balanceDue)}`, tone: w.money.profit < 0 ? "bad" : "good" }
            : { icon: BadgeIndianRupee, label: "Balance due", value: rupees(w.money.balanceDue), sub: w.money.balanceDue > 0.5 ? "Still to collect" : "Nothing due", tone: w.money.balanceDue > 0.5 ? "warn" : "good" },
        ]} />

        <ProgressCard stages={stages} closedNote={closedNote} flowNext={flowNext} />

        <RecordTabs label="Booking sections" tabs={[
          { id: "overview", label: "Overview", count: w.tasks.filter((t) => t.status === "open").length, content: overview },
          { id: "details", label: "Details", content: (
            <div className="max-w-4xl">
              <BookingForm bookingId={b.id} initial={initial} can={w.can} vehicles={w.vehicles} vendors={w.vendors} drivers={w.drivers}
                websiteFare={fare?.kind === "priced" ? fare.total : null} vendorPrices={w.vendorPrices} share={share} />
            </div>
          ) },
          { id: "money", label: "Money", count: w.payments.length, content: money },
          { id: "documents", label: "Documents", count: w.documents.length, content: (
            <div className="max-w-4xl"><DocumentsPanel bookingId={b.id} documents={w.documents} status={b.status} canBilling={w.can.billing} invoiceOptions={invoiceOptions} /></div>
          ) },
          { id: "activity", label: "Activity", count: events.length, content: activity },
        ]} />
      </div>
    </RecordProvider>
  );
}
