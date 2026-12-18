import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/site/page-header";
import { BookingSteps } from "@/components/booking/steps";
import { JourneySummary } from "@/components/booking/journey-summary";
import { ResultsView } from "@/components/booking/results-view";
import { RouteCard } from "@/components/booking/route-card";
import { Alert } from "@/components/ui/misc";
import { getAirports, getSettings } from "@/modules/content/queries";
import { getEnquirySession, isJourneyStillValid, quoteAll } from "@/modules/bookings/service";
import { hasPermitLine } from "@/modules/fares/engine";

export const metadata: Metadata = { title: "Available vehicles", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await getEnquirySession();
  if (!session) redirect("/book");
  const sp = await searchParams;
  const [{ site, booking }, airports, quotes] = await Promise.all([getSettings(), getAirports(), quoteAll(session.journey)]);
  const cls = sp.class?.slice(0, 60) ?? quotes.categories.find((c) => c.id === session.categoryId)?.slug;
  const seats = Number(sp.seats ?? session.capacity ?? 0) || undefined;
  const outstation = session.journey.tripType === "round_trip" || session.journey.tripType === "one_way";

  return (
    <>
    <PageHeader eyebrow="Step 3 of 4" title="Choose your vehicle" subtitle="Compare seats and fares for your trip.">
      <BookingSteps current={3} />
    </PageHeader>
    <div className="container-x py-8 sm:py-12">
      <div className="space-y-6">
        <JourneySummary journey={session.journey} airports={airports} booking={booking} mode="update" />
        {!isJourneyStillValid(session.journey) && <Alert tone="warn">Your trip date has passed or is too soon. Please update your search.</Alert>}
        {/* Outstation: the route beside the fares worked out from it. Below lg it comes first. */}
        <div className={outstation ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_396px]" : undefined}>
          <aside className="lg:order-2 empty:hidden"><RouteCard journey={session.journey} route={quotes.route} permitInFare={quotes.results.some((r) => hasPermitLine(r.fare))} className="lg:sticky lg:top-24" /></aside>
          <ResultsView results={quotes.results} categories={quotes.categories} initialClass={cls} initialSeats={seats} phone={site.phone} />
        </div>
      </div>
    </div>
    </>
  );
}
