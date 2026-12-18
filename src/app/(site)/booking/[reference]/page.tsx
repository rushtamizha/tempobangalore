import { PageHeader } from "@/components/site/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { FareBreakdown } from "@/components/booking/fare-breakdown";
import { Button } from "@/components/ui/button";
import { describeJourney } from "@/modules/bookings/describe";
import { getBookingForGuest } from "@/modules/bookings/service";
import { getSettings } from "@/modules/content/queries";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Booking status", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const STATUS = {
  pending_confirmation: { title: "Booking Request Received", icon: Clock3, tone: "text-brand-600 bg-brand-50", body: "Our team is checking availability and will confirm by phone and email." },
  confirmed: { title: "Booking Confirmed", icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50", body: "Your booking is confirmed. Vehicle and driver details will follow." },
  assigned: { title: "Booking Confirmed · Vehicle Assigned", icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50", body: "A vehicle has been assigned to your trip." },
  completed: { title: "Trip Completed", icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50", body: "Thank you for travelling with us." },
  cancelled: { title: "Booking Cancelled", icon: XCircle, tone: "text-red-600 bg-red-50", body: "This booking has been cancelled." },
  declined: { title: "Request Not Accepted", icon: XCircle, tone: "text-red-600 bg-red-50", body: "We couldn't fulfil this request. Please contact us for alternatives." },
} as const;

export default async function BookingStatusPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ t?: string; new?: string }> }) {
  const [{ reference }, { t, new: isNew }] = await Promise.all([params, searchParams]);
  const [b, { site }] = await Promise.all([getBookingForGuest(reference, t ?? ""), getSettings()]);
  if (!b) notFound();
  const s = STATUS[b.status as keyof typeof STATUS] ?? STATUS.pending_confirmation;
  const Icon = s.icon;

  return (
    <>
    <PageHeader eyebrow="Booking status" title={`Booking ${b.reference}`} align="center" className="pb-16" />
    <div className="container-x relative z-10 -mt-14 max-w-3xl pb-10 sm:pb-14">
      <div className="card p-6 text-center sm:p-10">
        <span className={`mx-auto grid size-16 place-items-center rounded-full ${s.tone}`}><Icon className="size-8" aria-hidden /></span>
        <h2 className="mt-4 text-3xl font-bold">{s.title}</h2>
        <p className="mt-2 text-muted">{s.body}</p>
        <p className="mt-4 inline-block rounded-xl bg-surface px-4 py-2 font-mono text-lg font-bold tracking-wide">{b.reference}</p>
        {isNew && <p className="mt-3 text-sm text-muted">{b.contact_email ? <>A copy has been sent to <strong>{b.contact_email}</strong>. </> : null}Bookmark this page to check your status.</p>}
      </div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <section className="card p-5 text-sm">
          <h2 className="mb-3 text-lg font-bold">Trip</h2>
          <dl className="space-y-2">
            <div className="flex justify-between gap-4"><dt className="text-muted">Vehicle</dt><dd className="text-right font-medium">{b.model.name}</dd></div>
            {describeJourney(b.journey).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            <div className="flex justify-between gap-4"><dt className="text-muted">Requested</dt><dd className="text-right font-medium">{formatDateTime(b.created_at)}</dd></div>
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="mb-3 text-lg font-bold">Fare (saved with your request)</h2>
          <FareBreakdown fare={b.fare_snapshot.fare} showLists={false} />
        </section>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="outline"><a href={`tel:${site.phone.replace(/\s/g, "")}`}>Call {site.phone}</a></Button>
        <Button asChild><Link href="/">Back to home</Link></Button>
      </div>
    </div>
    </>
  );
}
