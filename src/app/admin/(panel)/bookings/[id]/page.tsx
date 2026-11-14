import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingActions, InternalNotes, ResendButton } from "@/components/admin/booking-actions";
import { FareBreakdown } from "@/components/booking/fare-breakdown";
import { Badge } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { BOOKING_STATUS_LABEL, getBookingDetail } from "@/modules/bookings/admin-service";
import { describeJourney } from "@/modules/bookings/describe";
import type { Journey } from "@/modules/bookings/schemas";
import type { FareResult } from "@/modules/fares/engine";

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const detail = await getBookingDetail((await params).id);
  if (!detail) notFound();
  const { booking: b, emails, vehicles } = detail;
  const lead = b.lead as { id: string; full_name: string; phone: string; email: string | null; booking_count: number };
  const events = [...(b.events as { id: number; from_status: string | null; to_status: string; note: string | null; created_at: string; actor: { email: string } | null }[])].sort((x, y) => x.id - y.id);
  const snapshot = b.fare_snapshot as { fare: FareResult; capturedAt: string };

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <div>
        <Link href="/admin/bookings" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Bookings</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-xl font-bold tracking-tight sm:text-2xl">{b.reference}</h1>
          <Badge tone={b.status === "pending_confirmation" ? "amber" : ["cancelled", "declined"].includes(b.status) ? "red" : "green"}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
          {b.is_custom_quote && <Badge tone="amber">Custom quote requested</Badge>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="panel grid grid-cols-1 gap-6 p-4 sm:p-5 sm:grid-cols-2">
            <div>
              <h2 className="mb-3 text-[15px] font-semibold">Journey</h2>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Vehicle</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{(b.model as { name: string }).name}</dd></div>
                {describeJourney(b.journey as Journey).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="shrink-0 text-muted">{k}</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{v}</dd></div>)}
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Pickup address</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{b.pickup_address}</dd></div>
                {b.vehicle && <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Assigned</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{(b.vehicle as { registration_no: string }).registration_no}</dd></div>}
              </dl>
            </div>
            <div>
              <h2 className="mb-3 text-[15px] font-semibold">Guest</h2>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Name</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]"><Link href={`/admin/customers/${lead.id}`} className="text-brand-700">{lead.full_name}</Link></dd></div>
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Mobile</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]"><a href={`tel:${b.guest_phone}`}>{b.guest_phone}</a></dd></div>
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Email</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{b.contact_email}</dd></div>
                <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Bookings by guest</dt><dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">{lead.booking_count}</dd></div>
                {b.notes && <div><dt className="shrink-0 text-muted">Guest notes</dt><dd className="mt-1 rounded-lg bg-surface p-2">{b.notes}</dd></div>}
              </dl>
              {(b.passengers as { full_name: string; age: number | null }[]).length > 0 && (
                <>
                  <h3 className="mt-4 mb-1 text-sm font-semibold">Co-passengers</h3>
                  <ul className="text-sm text-muted">{(b.passengers as { full_name: string; age: number | null }[]).map((p, i) => <li key={i}>{p.full_name}{p.age ? ` (${p.age})` : ""}</li>)}</ul>
                </>
              )}
            </div>
          </section>
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-1 text-[15px] font-semibold">Fare snapshot</h2>
            <p className="mb-4 text-xs text-muted">Captured {formatDateTime(snapshot.capturedAt)}. Later tariff changes do not alter this booking.</p>
            <FareBreakdown fare={snapshot.fare} />
          </section>
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-3 text-[15px] font-semibold">Emails</h2>
            <ul className="divide-y divide-line text-sm">
              {emails.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-56"><p className="truncate font-medium">{e.subject}</p><p className="text-xs text-muted [overflow-wrap:anywhere]">{e.to_email} · {formatDateTime(e.created_at)}{e.last_error ? ` · ${e.last_error}` : ""}</p></div>
                  <div className="flex items-center gap-2"><Badge tone={e.status === "sent" ? "green" : e.status === "queued" || e.status === "sending" ? "brand" : "red"}>{e.status}</Badge><ResendButton emailId={e.id} /></div>
                </li>
              ))}
              {!emails.length && <li className="py-4 text-muted">No emails.</li>}
            </ul>
          </section>
        </div>
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <BookingActions bookingId={b.id} status={b.status} vehicles={vehicles} currentVehicle={b.vehicle_id} />
          <InternalNotes bookingId={b.id} initial={b.internal_notes ?? ""} />
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-3 text-[15px] font-semibold">History</h2>
            <ol className="space-y-3 text-sm">
              {events.map((e) => (
                <li key={e.id} className="border-l-2 border-brand-100 pl-3">
                  <p className="font-medium">{e.from_status ? `${BOOKING_STATUS_LABEL[e.from_status]} → ` : ""}{BOOKING_STATUS_LABEL[e.to_status]}</p>
                  <p className="text-xs text-muted [overflow-wrap:anywhere]">{formatDateTime(e.created_at)}{e.actor ? ` · ${e.actor.email}` : " · guest"}</p>
                  {e.note && <p className="mt-0.5 text-muted">{e.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
