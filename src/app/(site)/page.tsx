import { Fragment } from "react";
import { Hero } from "@/components/home/hero";
import { ServicesSection } from "@/components/home/services";
import { FleetSection } from "@/components/home/fleet";
import { ContactCta, FaqList, GoogleReviews, Partners, SeoDirectory } from "@/components/home/simple-sections";
import { WhyUs } from "@/components/home/why-us";
import { ReviewsBand } from "@/components/home/reviews";
import { HowItWorks } from "@/components/home/how-it-works";
import { JsonLd, faqJsonLd, siteMetadata, websiteJsonLd } from "@/modules/cms/seo";
import {
  getAirports, getFleet, getGlobalFaqs, getHomeSections, getPageLinks, getPartners, getPricing, getServices, getSettings, getTestimonials,
} from "@/modules/content/queries";
import { homeSections } from "@/modules/content/home-sections";

export const revalidate = 3600;

export const metadata = siteMetadata({
  title: "Tempo Traveller & Urbania Rental in Bangalore | TTBooking.in",
  absoluteTitle: true,
  description: "Book Tempo Traveller and Force Urbania rentals in Bangalore for outstation trips, weddings, airport transfers and local sightseeing. Transparent tariff.",
  path: "/",
});

export default async function HomePage() {
  const [sections, { site, booking }, airports, services, fleet, pricing, faqs, testimonials, partners, links] = await Promise.all([
    getHomeSections(), getSettings(), getAirports(), getServices(), getFleet(), getPricing(), getGlobalFaqs(),
    getTestimonials(), getPartners(), getPageLinks(),
  ]);

  // Published client logos always show (Admin → Marketing → Partners / Client Logos).
  const enabled = homeSections(sections, partners.length > 0);
  const hasHero = enabled.some((s) => s.key === "hero");
  const faqSection = enabled.find((s) => s.key === "faqs");

  return (
    <>
      {!hasHero && <h1 className="sr-only">Tempo Traveller & Urbania Rental in Bangalore</h1>}
      {enabled.map((s) => {
        switch (s.key) {
          case "hero": return <Hero key={s.key} section={s} site={site} airports={airports} booking={booking} fleet={fleet} />;
          case "services": return <Fragment key={s.key}><ServicesSection section={s} services={services} /><HowItWorks /></Fragment>;
          case "fleet": return <FleetSection key={s.key} section={s} categories={fleet.categories} models={fleet.models} pricing={pricing} />;
          // Customer reviews sit directly under Why book with us.
          case "why_us": return <Fragment key={s.key}><WhyUs section={s} models={fleet.models} pricing={pricing} /><ReviewsBand testimonials={testimonials} site={site} /></Fragment>;
          case "google_reviews": return <GoogleReviews key={s.key} section={s} site={site} />;
          case "partners": return <Partners key={s.key} section={s} partners={partners} />;
          case "faqs": return <FaqList key={s.key} faqs={faqs.slice(0, s.max_items)} heading={s.heading} />;
          case "seo_directory": return <SeoDirectory key={s.key} section={s} links={links} />;
          case "contact_cta": return <ContactCta key={s.key} section={s} site={site} />;
          default: return null;
        }
      })}
      <JsonLd data={websiteJsonLd(site)} />
      {faqSection && faqs.length > 0 && <JsonLd data={faqJsonLd(faqs.slice(0, faqSection.max_items))} />}
    </>
  );
}
