import type { Metadata } from "next";
import { BookingForm } from "@/components/booking/booking-form";
import { PageHeader } from "@/components/site/page-header";
import { BookingSteps } from "@/components/booking/steps";
import { DetailsForm } from "@/components/booking/details-form";
import { JourneySummary } from "@/components/booking/journey-summary";
import { Alert } from "@/components/ui/misc";
import { decodeJourney } from "@/modules/bookings/codec";
import { journeySchema, TRIP_TYPES, type TripType } from "@/modules/bookings/schemas";
import { siteMetadata } from "@/modules/cms/seo";
import { getAirports, getFleet, getSettings } from "@/modules/content/queries";

// The booking form changes with every trip, so it stays out of search results; links on it are still followed.
export const metadata: Metadata = siteMetadata({
  title: "Book a Tempo Traveller or Urbania",
  description: "Choose the trip, dates and vehicle, see the fare, and send your booking request to TTBooking.in.",
  path: "/book",
  robots: { index: false, follow: true },
});

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ booking }, airports, { categories, models }] = await Promise.all([getSettings(), getAirports(), getFleet()]);
  const raw = decodeJourney(sp.j);
  const parsed = raw ? journeySchema.safeParse(raw) : null;
  const tripType = TRIP_TYPES.includes(sp.trip as TripType) ? (sp.trip as TripType) : undefined;
  const prefill = { tripType, ...(sp.to ? { destination: { label: sp.to.slice(0, 200) } } : {}) };
  // A vehicle type's page sends its own class along, so the next step starts with it chosen.
  const vehicleClass = categories.some((c) => c.slug === sp.class) ? sp.class : undefined;

  return (
    <>
    <PageHeader
      eyebrow={parsed?.success ? "Step 2 of 4" : "Step 1 of 4"}
      title={parsed?.success ? "Your details" : "Plan your trip"}
      subtitle={parsed?.success ? "Choose a vehicle class and tell us how to reach you." : "Tell us where and when, and we'll show matching vehicles and fares."}
    >
      <BookingSteps current={parsed?.success ? 2 : 1} />
    </PageHeader>
    <div className="container-x py-8 sm:py-12">
      {parsed?.success ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <JourneySummary journey={parsed.data} airports={airports} booking={booking} mode="start" />
            <DetailsForm journey={parsed.data} categories={categories} models={models.filter((m) => m.availability !== "hidden")} defaultClass={vehicleClass} />
          </div>
          <aside className="hidden lg:block">
            <div className="card sticky top-24 space-y-3 p-5 text-sm">
              <h2 className="text-base font-bold">How booking works</h2>
              <ol className="list-decimal space-y-2 pl-4 text-muted">
                <li>Share your trip and contact details.</li>
                <li>Compare vehicles with transparent fare breakdowns.</li>
                <li>Submit a booking request. No payment is needed.</li>
                <li>Our team confirms availability by phone and email.</li>
              </ol>
            </div>
          </aside>
        </div>
      ) : (
        <>
          {raw && parsed && !parsed.success && <Alert tone="warn" className="mb-4">Some trip details need updating (for example, dates in the past).</Alert>}
          <BookingForm initial={(raw as object) ?? prefill} airports={airports} booking={booking} vehicleClass={vehicleClass} />
        </>
      )}
    </div>
    </>
  );
}
