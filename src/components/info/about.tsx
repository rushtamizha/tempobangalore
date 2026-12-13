import Link from "next/link";
import { ArrowUpRight, CalendarCheck2, IdCard, MessageSquareText, Route, Star, Users, type LucideIcon } from "lucide-react";
import { HowItWorks } from "@/components/home/how-it-works";
import { ReviewsBand } from "@/components/home/reviews";
import { CtaBand } from "@/components/home/simple-sections";
import { SmartImage } from "@/components/site/smart-image";
import { SectionHeading } from "@/components/ui/misc";
import { BRAND_BYLINE } from "@/lib/brand";
import { cancellationRule, seatSpan, seatsText } from "@/modules/content/policy";
import { getFleet, getSettings, getTestimonials } from "@/modules/content/queries";
import { Destinations } from "./destinations-map";
import { InfoHero, type Fact } from "./parts";
import { VisitUs } from "./visit-us";

export async function About() {
  const [{ site }, { categories, models }, testimonials] = await Promise.all([getSettings(), getFleet(), getTestimonials()]);
  const seats = seatSpan(categories, models);
  const rule = cancellationRule(site.cancellationTerms);
  const rating = site.googleRating;

  const facts: Fact[] = [
    ...(rating ? [{ icon: Star, value: `${rating.value.toFixed(1)} out of 5`, label: `From ${rating.count.toLocaleString("en-IN")} Google reviews` }] : []),
    ...(seats ? [{ icon: Users, value: `${seats[0]} to ${seats[1]} seats`, label: `Across ${categories.length} vehicle types` }] : []),
    { icon: MessageSquareText, value: site.hours, label: "Phone and WhatsApp" },
  ];
  const ways: { icon: LucideIcon; title: string; body: string }[] = [
    { icon: Route, title: "You see how the fare is made", body: "The booking form shows the road on a map, the rate per km and what is paid on top." },
    { icon: MessageSquareText, title: "You ask first and pay later", body: "A booking request is free to send. We ask for an advance once the vehicle is confirmed." },
    { icon: IdCard, title: "You know who is driving", body: "Before the trip we send the vehicle number and the driver's name and mobile." },
    ...(rule ? [{ icon: CalendarCheck2, title: "You can cancel", body: `Cancellation is free up to ${rule.hours} hours before pickup.` }] : []),
  ];

  return (
    <>
      <InfoHero
        path="/about" name="About Us" eyebrow="About us" title="Tempo Travellers, Urbanias and buses with a driver"
        lead={`${site.name} ${BRAND_BYLINE} rents group vehicles from Bengaluru for outstation trips, weddings, company travel and airport transfers.`}
        facts={facts}
      />

      <section className="section container-x" aria-labelledby="fleet-h">
        <SectionHeading eyebrow="Fleet" title={<span id="fleet-h">What we rent</span>} subtitle="Every vehicle comes with a driver. Choose by the number of people travelling." />
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/fleet/${c.slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-3xl bg-ink">
                {c.image_url && <SmartImage src={c.image_url} alt={c.name} fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />}
                <span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" aria-hidden />
                <span className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 text-white">
                  <span>
                    <span className="block font-display text-xl font-bold">{c.name}</span>
                    {c.seat_range && <span className="mt-0.5 block text-sm text-white/80">{seatsText(c.seat_range)}</span>}
                  </span>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur transition-colors group-hover:bg-white group-hover:text-ink" aria-hidden><ArrowUpRight className="size-5" /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="section bg-surface" aria-labelledby="roads-h">
        <div className="container-x">
          <SectionHeading eyebrow="Outstation" title={<span id="roads-h">By road from Bengaluru</span>} subtitle="Road distance one way to nine places. Pick one to fill in the booking form." />
          <Destinations />
        </div>
      </section>

      <section className="section container-x" aria-labelledby="ways-h">
        <SectionHeading eyebrow="Booking with us" title={<span id="ways-h">What you can expect</span>} />
        <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2">
          {ways.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-5 bg-white p-6 sm:p-8">
              <Icon className="size-6 shrink-0 text-brand-600" aria-hidden />
              <div>
                <h3 className="text-lg font-bold text-ink">{title}</h3>
                <p className="mt-1.5 leading-relaxed text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <ReviewsBand testimonials={testimonials} site={site} />
      <HowItWorks />

      <section className="container-x pb-8" aria-labelledby="visit-h">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <SectionHeading eyebrow="Office" title={<span id="visit-h">Where to find us</span>} subtitle="Call before you come, so the right person is there to help you." />
          <VisitUs site={site} />
        </div>
      </section>
      <CtaBand heading="Tell us about your trip" text="Send your route and dates, and we check which vehicles are free." site={site} />
    </>
  );
}
