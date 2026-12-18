import { CalendarRange, Clock, Route } from "lucide-react";
import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { andList, formatDate } from "@/lib/utils";
import { BOOKING_RULES } from "@/modules/bookings/schemas";
import { faqJsonLd, JsonLd } from "@/modules/cms/seo";
import { getPricing, getSettings } from "@/modules/content/queries";
import { getSitePage } from "@/modules/content/site-pages-server";
import { permitStates } from "@/modules/fares/engine";
import type { Faq } from "@/modules/content/types";
import { InfoBody, InfoHero, PolicyLinks, TextLink, type InfoSection } from "./parts";

/** The day the wording of the terms or the privacy policy last changed. Update it together with either page. */
export const POLICIES_UPDATED = "2026-12-12";

const FAQS: Faq[] = [
  { id: "pay", question: "Do I have to pay to send a request?", answer: "No. We confirm the vehicle first, then ask for the advance." },
  { id: "confirmed", question: "How will I know my booking is confirmed?", answer: "Our team checks the vehicle for your dates and tells you by phone or email. Your booking page shows the status too." },
  { id: "stops", question: "Can I add stops during the trip?", answer: "Yes. Add them when you book or tell the driver on the day. Extra km are charged at the rate shown with your fare." },
  { id: "driver", question: "Can I rent a vehicle without a driver?", answer: "No. Every vehicle comes with a driver." },
];

const { minLeadHours, maxAdvanceDays, maxTripDays } = BOOKING_RULES;
const ahead = maxAdvanceDays === 365 ? "1 year" : `${maxAdvanceDays} days`;

export async function Terms() {
  const [{ site }, pricing, text] = await Promise.all([getSettings(), getPricing(), getSitePage("terms")]);
  const permits = permitStates(pricing.permits);
  const sections: InfoSection[] = [
    {
      id: "request", title: "Sending a request",
      body: <p>The booking form sends us a request with your trip and the vehicle you chose. It is free to send. An online request needs at least {minLeadHours} hours&apos; notice and can be for a date up to {ahead} away. For anything sooner, call us.</p>,
    },
    {
      id: "confirmed", title: "When a booking is confirmed",
      body: <p>Your booking is confirmed once our team has checked the vehicle and told you so by phone or email. Until then it is a request, and we may have to decline it if no vehicle is free.</p>,
    },
    {
      id: "details", title: "Your trip details",
      body: <p>Please give us the correct pickup point, destination, dates and number of passengers. We choose the vehicle and work out the fare from them, so a change to any of them can change the fare.</p>,
    },
    {
      id: "vehicle", title: "Vehicle, seats and driver",
      body: <p>Each vehicle is listed with its passenger seats. The driver has a separate seat. Book a vehicle with a seat for every person travelling. Every vehicle comes with a driver, and we send you the vehicle number and the driver&apos;s name and mobile before the trip.</p>,
    },
    {
      id: "fares", title: "Fares and extras",
      body: <p>Outstation fares go by the road distance to your destination and back. {permits.length ? `Driver bata, toll and parking are paid on top. The ${andList(permits)} permit is added to the fare, and any other state permit is paid on top.` : "Driver bata, toll, parking and state permits are paid on top."} The <TextLink href="/pricing-policy">Pricing Policy</TextLink> explains each of them.</p>,
    },
    {
      id: "route", title: "Route, extra km and extra hours",
      body: <p>An outstation fare covers the direct road. Local packages cover a set number of hours and km. Anything beyond that is charged at the rates shown with your fare.</p>,
    },
    {
      id: "payment", title: "Payment",
      body: <p>We ask for an advance once the vehicle is confirmed and send an invoice for it. The final invoice has the agreed price and any extras from the trip, less your advance.</p>,
    },
    {
      id: "cancelling", title: "Cancelling a booking",
      body: <p>{site.cancellationTerms} The <TextLink href="/cancellation-policy">Cancellation Policy</TextLink> has the steps.</p>,
    },
    {
      id: "privacy", title: "Your personal details",
      body: <p>We use the details you give us to run your booking. The <TextLink href="/privacy-policy">Privacy Policy</TextLink> lists what we collect and who sees it.</p>,
    },
    {
      id: "updates", title: "Changes to these terms",
      body: <p>When we change this page, we change the date at the top. Questions about these terms can go to <TextLink href={`mailto:${site.email}`}>{site.email}</TextLink>.</p>,
    },
  ];
  return (
    <>
      <InfoHero
        path="/terms" name={text.name} eyebrow={`Updated ${formatDate(POLICIES_UPDATED)}`} title={text.heading}
        lead={text.summary}
        facts={[
          { icon: Clock, value: `${minLeadHours} hours`, label: "Shortest notice for an online request" },
          { icon: CalendarRange, value: ahead, label: "How far ahead you can book" },
          { icon: Route, value: `${maxTripDays} days`, label: "Longest trip you can book online" },
        ]}
      />
      <InfoBody sections={sections} numbered />
      <FaqList faqs={FAQS} heading="Questions about booking" />
      <PolicyLinks current="/terms" />
      <CtaBand heading="Ready to send a request?" text="It is free to send, and our team checks the vehicle for your dates." site={site} />
      <JsonLd data={faqJsonLd(FAQS)} />
    </>
  );
}
