import { PageHeader } from "@/components/site/page-header";
import { getSettings } from "@/modules/content/queries";

// Shown only until the business publishes its own "privacy-policy" / "terms" CMS pages.
export const LEGAL_FALLBACK: Record<string, { title: string; description: string }> = {
  "privacy-policy": { title: "Privacy Policy", description: "How TTBooking.in uses the details you give when you enquire about or book a Tempo Traveller or Urbania." },
  terms: { title: "Terms & Cancellation", description: "Booking, payment and cancellation terms for Tempo Traveller and Force Urbania rentals from TTBooking.in." },
};

export async function LegalFallback({ slug }: { slug: string }) {
  const { site } = await getSettings();
  const isPrivacy = slug === "privacy-policy";
  return (
    <>
    <PageHeader eyebrow="Legal" title={LEGAL_FALLBACK[slug]!.title} />
    <div className="container-x max-w-3xl py-12">
      <div className="prose-tib">
        {isPrivacy ? (
          <>
            <p>{site.legalName} collects only the details you submit (name, mobile number, email, pickup address, trip details and optional co-passenger names) to respond to your enquiry and manage your booking.</p>
            <p>We do not sell your data. Details are stored securely and shared only with the driver assigned to your trip where necessary. To request deletion of your data, email <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
          </>
        ) : (
          <>
            <p>Submitting a booking request does not guarantee a booking. A booking is confirmed only after our team confirms availability by phone or email.</p>
            <p>{site.cancellationTerms}</p>
            <p>Toll, parking, state permits and other charges are payable as shown in your fare breakdown. Extra kilometres and hours are charged at the published tariff.</p>
          </>
        )}
      </div>
    </div>
    </>
  );
}
