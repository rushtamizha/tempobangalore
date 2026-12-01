import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, ClipboardList, MapPinned, MessagesSquare, UserRound, Users } from "lucide-react";
import { SummaryStrip } from "@/components/admin/crm/booking-overview";
import { EnquiryActions, EnquiryForm, type EnquiryValue } from "@/components/admin/crm/enquiry-form";
import { placeName, whenLabel } from "@/components/admin/crm/list-bits";
import { TasksPanel } from "@/components/admin/crm/tasks-panel";
import { Panel, PanelLink } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "@/components/admin/status-tone";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime, istLocalToISO } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { getAirports, getSettings } from "@/modules/content/queries";
import { getStaffOptions } from "@/modules/crm/server/lists";
import { BOOKING_STATUS_LABEL, ENQUIRY_STATUS_LABEL, QUOTATION_STATUS_LABEL, SERVICE_LABEL, SOURCE_LABEL, emptyTrip, isoToIst, rupees, tripFromJourney, type ServiceType, emptyCustomer } from "@/modules/crm/shared";

export const metadata = { title: "Enquiry" };

/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON from the website */

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("crm");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const [{ data: e }, { data: models }, airports, { booking: bookingSettings }, staff] = await Promise.all([
    isNew ? Promise.resolve({ data: null }) : db.from("enquiries")
      .select("*, lead:guest_leads(id, full_name, phone, email, enquiry_count, booking_count), category:vehicle_categories(name)").eq("id", id).maybeSingle(),
    db.from("vehicle_models").select("id, name, seats").order("sort_order"),
    getAirports().catch(() => []),
    getSettings(),
    getStaffOptions(),
  ]);
  if (!isNew && !e) notFound();
  const [{ data: tasks }, { data: quotes }, { data: bookings }] = isNew ? [{ data: [] }, { data: [] }, { data: [] }] : await Promise.all([
    db.from("tasks").select("id, title, kind, priority, status, due_at, assigned_to").eq("enquiry_id", id),
    db.from("quotations").select("id, number, status, total, created_at").eq("enquiry_id", id).order("created_at"),
    db.from("bookings").select("id, reference, status, start_at").eq("enquiry_id", id),
  ]);
  const lead = e?.lead as { id: string; full_name: string; phone: string; email: string | null; enquiry_count: number; booking_count: number } | undefined;
  const journey = (e?.journey ?? null) as Record<string, unknown> | null;
  const initial: EnquiryValue = e ? {
    customer: { ...emptyCustomer(), name: lead?.full_name ?? "", phone: lead?.phone ?? "", email: lead?.email ?? "" },
    serviceType: (e.service_type ?? e.trip_type) as ServiceType, modelId: e.model_id ?? null,
    trip: { ...tripFromJourney(journey, e.pickup_address), passengers: e.passenger_count ?? e.capacity ?? null, extra: (journey?.extra as Record<string, string>) ?? {} },
    notes: e.notes ?? "", status: e.status, assignedTo: e.assigned_to ?? null, nextFollowUpAt: isoToIst(e.next_follow_up_at), lostReason: e.lost_reason ?? "",
    source: e.source ?? "website", isTest: e.is_test ?? false,
  } : {
    customer: emptyCustomer(), serviceType: "round_trip", modelId: null, trip: emptyTrip(), notes: "", status: "new", assignedTo: null,
    nextFollowUpAt: "", lostReason: "", source: "phone", isTest: false,
  };
  const booking = (bookings ?? [])[0] ?? null;

  // Key facts for the strip under the header.
  const j = (journey ?? {}) as any;
  const service = (e?.service_type ?? e?.trip_type) as ServiceType | undefined;
  const open = e ? ["new", "contacted", "quoted"].includes(e.status) : false;
  const follow = e?.next_follow_up_at as string | null | undefined;
  const overdue = Boolean(follow) && open && new Date(follow!).getTime() < Date.now();
  const modelName = (models ?? []).find((m) => m.id === e?.model_id)?.name ?? (e?.category as { name: string } | null)?.name ?? null;
  const pax = e?.passenger_count ?? e?.capacity ?? null;
  const route = j.tripType === "airport"
    ? { value: [j.airportCode, j.terminal].filter(Boolean).join(" ") || "Airport", sub: placeName(j.location) ? `${j.direction === "drop" ? "from" : "to"} ${placeName(j.location)}` : undefined }
    : j.tripType === "local"
      ? { value: "Local rental", sub: placeName(j.pickup) || e?.pickup_address }
      : { value: placeName(j.destination) || placeName(j.pickup) || "Not given", sub: placeName(j.destination) && placeName(j.pickup) ? `from ${placeName(j.pickup)}` : undefined };
  const staffName = (sid: string | null) => (sid ? staff.find((x) => x.id === sid)?.full_name ?? "Staff" : "Owner");
  const facts = e ? [
    { icon: ClipboardList, label: "Trip", value: service ? SERVICE_LABEL[service] : "Not given", sub: modelName ?? "Any vehicle" },
    { icon: CalendarClock, label: "Travel date", value: typeof j.pickupAt === "string" ? whenLabel(istLocalToISO(j.pickupAt)) : "Not given",
      sub: typeof j.returnAt === "string" ? `Return ${whenLabel(istLocalToISO(j.returnAt))}` : undefined, tone: typeof j.pickupAt === "string" ? undefined : ("warn" as const) },
    { icon: MapPinned, label: "Route", value: route.value, sub: route.sub },
    { icon: Users, label: "Group", value: pax ? `${pax} people` : "Not given", sub: e.capacity ? `Asked for ${e.capacity} seats` : undefined },
    { icon: MessagesSquare, label: "Follow-up", value: follow ? whenLabel(follow) : open ? "Not set" : "Not needed", sub: overdue ? "Overdue" : `Handled by ${staffName(e.assigned_to)}`,
      tone: overdue || (open && !follow) ? ("warn" as const) : undefined },
    { icon: UserRound, label: "Customer", value: lead ? `${lead.enquiry_count} enquir${lead.enquiry_count === 1 ? "y" : "ies"}` : "New customer",
      sub: lead ? `${lead.booking_count} booking${lead.booking_count === 1 ? "" : "s"} so far` : undefined },
  ] : [];

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <Link href="/admin" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Overview</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{isNew ? "New enquiry" : `Enquiry from ${lead?.full_name ?? "customer"}`}</h1>
            {e && <Badge tone={statusTone(e.status)}>{ENQUIRY_STATUS_LABEL[e.status] ?? e.status}</Badge>}
            {e?.is_test && <Badge tone="amber">Test</Badge>}
          </div>
          {e && (
            <p className="mt-1 text-sm text-muted" title={formatDateTime(e.created_at)}>
              Received {whenLabel(e.created_at)} · {SOURCE_LABEL[e.source] ?? e.source}{lead?.phone ? ` · ${lead.phone}` : ""}
            </p>
          )}
        </div>
        {!isNew && lead && <EnquiryActions id={id} phone={lead.phone} name={lead.full_name} bookingId={booking?.id ?? null} />}
      </div>
      {facts.length > 0 && <SummaryStrip items={facts} />}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <EnquiryForm key={e?.updated_at ?? "new"} id={isNew ? null : id} initial={initial} models={models ?? []} airports={airports} packages={bookingSettings.localPackages} staff={staff} booked={Boolean(booking)} />
        </div>
        {!isNew && lead && (
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {booking && (
              <Panel title="Booking" action={<PanelLink href={`/admin/bookings/${booking.id}`}>Open</PanelLink>}>
                <Link href={`/admin/bookings/${booking.id}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-mono font-semibold text-brand-700">{booking.reference}</span>
                  <Badge tone={statusTone(booking.status)}>{BOOKING_STATUS_LABEL[booking.status] ?? booking.status}</Badge>
                </Link>
                {booking.start_at && <p className="mt-1 text-xs text-muted">Trip {whenLabel(booking.start_at)}</p>}
              </Panel>
            )}
            <TasksPanel tasks={tasks ?? []} staff={staff} enquiryId={id} title="Follow-up tasks" />
            <Panel title="Quotations" action={!booking ? <PanelLink href={`/admin/quotations/new?enquiry=${id}`}>New quotation</PanelLink> : undefined}>
              {(quotes ?? []).length ? (
                <ul className="divide-y divide-line/70 text-sm">
                  {(quotes ?? []).map((q) => (
                    <li key={q.id}>
                      <Link href={`/admin/quotations/${q.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-700">
                        <span className="min-w-0">
                          <span className="block font-medium text-ink">{q.number ?? "Draft"}</span>
                          <span className="block text-xs text-muted">{whenLabel(q.created_at)}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="tabular-nums">{rupees(q.total)}</span>
                          <Badge tone={statusTone(q.status, "quotation")}>{QUOTATION_STATUS_LABEL[q.status] ?? q.status}</Badge>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">No quotation yet.</p>}
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
