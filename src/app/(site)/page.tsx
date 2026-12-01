import { Fragment } from "react";
import { Hero } from "@/components/home/hero";
import { ServicesSection } from "@/components/home/services";
import { FleetSection } from "@/components/home/fleet";
import { ContactCta, FaqList, GoogleReviews, Partners, SeoDirectory } from "@/components/home/simple-sections";
import { WhyUs } from "@/components/home/why-us";
import { Testimonials } from "@/components/home/testimonials-lazy";
import { GoogleG } from "@/components/home/testimonials";
import { Star } from "lucide-react";
import { HowItWorks } from "@/components/home/how-it-works";
import { Newsletter } from "@/components/home/newsletter";
import { JsonLd, faqJsonLd, siteMetadata, websiteJsonLd } from "@/modules/cms/seo";
import type { HomeSection } from "@/modules/content/types";
import {
  getAirports, getFleet, getGlobalFaqs, getHomeSections, getPageLinks, getPartners, getPricing, getServices, getSettings, getTestimonials,
} from "@/modules/content/queries";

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

  const enabled = sections.filter((s) => s.is_enabled).sort((a, b) => a.sort_order - b.sort_order);
  const hasHero = enabled.some((s) => s.key === "hero");
  const faqSection = enabled.find((s) => s.key === "faqs");
  const testimonialSection = enabled.find((s) => s.key === "testimonials");

  // Dark photo-backed band (same style as page headers/footer); only real testimonials from Admin are shown.
  const reviews = (s: HomeSection) =>
    testimonials.length ? (
        <section key={s.key} className="site-footer section" aria-labelledby="reviews-h">
          <div className="container-x">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="eyebrow mb-2 !text-amber-300">Reviews</p>
                <h2 id="reviews-h" className="text-3xl font-bold text-white sm:text-4xl">{s.heading ?? "What our travellers say"}</h2>
                {s.subheading && <p className="mt-3 text-white/70">{s.subheading}</p>}
              </div>
              {/* Rating summary only from the genuine figures entered in Admin → Settings */}
              {site.googleRating && (
                <a href={site.googleReviewsUrl ?? undefined} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-4 rounded-2xl bg-white px-5 py-4 text-ink transition hover:-translate-y-0.5">
                  <GoogleG className="size-9" />
                  <span>
                    <span className="flex items-center gap-2"><strong className="text-2xl">{site.googleRating.value.toFixed(1)}</strong>
                      <span className="flex">{Array.from({ length: 5 }).map((_, k) => <Star key={k} className={`size-4 ${k < Math.round(site.googleRating!.value) ? "fill-[#fbbc04] text-[#fbbc04]" : "fill-line text-line"}`} aria-hidden />)}</span>
                    </span>
                    <span className="text-xs text-muted">{site.googleRating.count.toLocaleString("en-IN")} Google reviews{site.googleReviewsUrl ? " · Read all" : ""}</span>
                  </span>
                </a>
              )}
            </div>
            <Testimonials items={testimonials.slice(0, s.max_items)} />
          </div>
        </section>
      ) : null;

  return (
    <>
      {!hasHero && <h1 className="sr-only">Tempo Traveller & Urbania Rental in Bangalore</h1>}
      {enabled.map((s) => {
        switch (s.key) {
          case "hero": return <Hero key={s.key} section={s} site={site} airports={airports} booking={booking} fleet={fleet} />;
          case "services": return <Fragment key={s.key}><ServicesSection section={s} services={services} /><HowItWorks /></Fragment>;
          case "fleet": return <FleetSection key={s.key} section={s} categories={fleet.categories} models={fleet.models} pricing={pricing} />;
          case "why_us": return <WhyUs key={s.key} section={s} models={fleet.models} pricing={pricing} />;
          case "testimonials": return faqSection ? null : reviews(s);
          case "google_reviews": return <GoogleReviews key={s.key} section={s} site={site} />;
          case "partners": return <Partners key={s.key} section={s} partners={partners} />;
          // Reviews always sit directly above the FAQ when both are enabled.
          case "faqs": return <Fragment key={s.key}>{testimonialSection && reviews(testimonialSection)}<FaqList faqs={faqs.slice(0, s.max_items)} heading={s.heading} /></Fragment>;
          case "seo_directory": return <SeoDirectory key={s.key} section={s} links={links} />;
          case "newsletter": return <Newsletter key={s.key} heading={s.heading} subheading={s.subheading} />;
          case "contact_cta": return <ContactCta key={s.key} section={s} site={site} />;
          default: return null;
        }
      })}
      <JsonLd data={websiteJsonLd(site)} />
      {faqSection && faqs.length > 0 && <JsonLd data={faqJsonLd(faqs.slice(0, faqSection.max_items))} />}
    </>
  );
}
