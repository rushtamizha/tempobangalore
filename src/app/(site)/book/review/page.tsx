import { PageHeader } from "@/components/site/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Snowflake, Users } from "lucide-react";
import { BookingSteps } from "@/components/booking/steps";
import { ReviewForm } from "@/components/booking/review-form";
import { SmartImage } from "@/components/site/smart-image";
import { Alert } from "@/components/ui/misc";
import { describeJourney } from "@/modules/bookings/describe";
import { getEnquirySession, isJourneyStillValid, quoteModel } from "@/modules/bookings/service";
import { getFleet, getSettings } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Review your booking", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ vehicle?: string }> }) {
  const session = await getEnquirySession();
  if (!session) redirect("/book");
  const { vehicle } = await searchParams;
  const [{ models }, { site }] = await Promise.all([getFleet(), getSettings()]);
  const model = models.find((m) => m.slug === vehicle && m.availability !== "hidden");
  if (!model) redirect("/book/results");
  const valid = isJourneyStillValid(session.journey);
  const fare = await quoteModel(session.journey, model);

  return (
    <>
    <PageHeader eyebrow="Step 4 of 4" title="Review your booking" subtitle="Add co-passengers, check the fare and send your request. No payment needed.">
      <BookingSteps current={4} />
    </PageHeader>
    <div className="container-x py-8 sm:py-12">
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="order-2 lg:order-1">
          {valid ? (
            <ReviewForm modelSlug={model.slug} defaultEmail={session.guest.email ?? ""} initialFare={fare} cancellationTerms={site.cancellationTerms} maxPassengers={model.seats} />
          ) : (
            <Alert tone="warn">Your trip date is no longer valid. <Link href="/book/results" className="font-semibold underline">Update your search</Link> to continue.</Alert>
          )}
        </div>
        <aside className="order-1 space-y-4 lg:order-2">
          <div className="card overflow-hidden lg:sticky lg:top-24">
            <div className="relative aspect-[16/9] bg-brand-50">
              {model.images[0] && <SmartImage src={model.images[0].url} alt={model.name} fill sizes="380px" className="object-cover" />}
            </div>
            <div className="space-y-4 p-5 text-sm">
              <div>
                <h2 className="text-lg font-bold">{model.name}</h2>
                <p className="mt-1 flex gap-4 text-muted"><span className="flex items-center gap-1"><Users className="size-4" aria-hidden />{model.seats} seats</span><span className="flex items-center gap-1"><Snowflake className="size-4" aria-hidden />{model.is_ac ? "AC" : "Non-AC"}</span></p>
                <Link href="/book/results" className="mt-1 inline-block text-xs font-semibold text-brand-600">Change vehicle</Link>
              </div>
              <dl className="space-y-2 border-t border-line pt-4">
                {describeJourney(session.journey).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
              </dl>
              <dl className="space-y-2 border-t border-line pt-4">
                <div className="flex justify-between gap-4"><dt className="text-muted">Guest</dt><dd className="font-medium">{session.guest.fullName}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted">Mobile</dt><dd className="font-medium">{session.guest.phone}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted">Pickup address</dt><dd className="text-right font-medium">{session.pickupAddress}</dd></div>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </div>
    </>
  );
}
