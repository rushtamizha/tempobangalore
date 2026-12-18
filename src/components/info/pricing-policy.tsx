import { Clock, Route, Wallet } from "lucide-react";
import { TariffTable } from "@/components/cms/tariff-table";
import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { andList, istDate } from "@/lib/utils";
import { faqJsonLd, JsonLd } from "@/modules/cms/seo";
import { getFleet, getPricing, getSettings } from "@/modules/content/queries";
import { getSitePage } from "@/modules/content/site-pages-server";
import type { Faq } from "@/modules/content/types";
import { airportRangeLabel, permitStates, pickEffective, startingPrice } from "@/modules/fares/engine";
import { FareExample, FareSum } from "./fare-example";
import { InAndOut, InfoBody, InfoHero, PolicyLinks, Steps, TextLink, type InfoSection } from "./parts";

const FAQS: Faq[] = [
  { id: "drop", question: "I only need a drop. Why does the fare cover the way back?", answer: "The driver has to bring the vehicle back to Bengaluru after dropping you, so the fare covers the road both ways." },
  { id: "bata", question: "Is driver bata part of the fare?", answer: "No. It is a set amount for each day of the trip, and you pay it on top of the fare." },
  { id: "quote", question: "Why does my trip show “Custom quote”?", answer: "We show a fare when the vehicle has a rate and we can measure the road. For any other trip, send the request and our team replies with the price." },
  { id: "company", question: "Can the invoice be in our company's name?", answer: "Yes. Share the company name and GSTIN with us, and we issue the invoice in that name." },
];

export async function PricingPolicy() {
  const [{ site, booking }, { models }, pricing, text] = await Promise.all([getSettings(), getFleet(), getPricing(), getSitePage("pricing-policy")]);
  const today = istDate(new Date());
  const shown = models.filter((m) => m.availability !== "hidden");
  const rated = shown.filter((m) => startingPrice(m.id, pricing, today).perKm || startingPrice(m.id, pricing, today).localFrom);
  const rules = shown.flatMap((m) => pickEffective(pricing.fareRules.filter((r) => r.model_id === m.id && r.trip_type === "round_trip"), today) ?? []);
  const hasMinimum = rules.some((r) => r.min_km_per_day > 0);
  const hasNight = rules.some((r) => r.night_allowance > 0);
  // Settings lists what a fare includes. Driver bata is never part of an outstation fare, and the driver always is.
  const included = [...new Set(["Driver", ...site.defaultInclusions.filter((x) => !/bata|allowance/i.test(x))])];
  const permits = permitStates(pricing.permits);
  // The km ranges airport transfers are priced by, nearest first.
  const ranges = [...new Set(pricing.airportFares.filter((f) => f.price > 0 && f.included_km > 0 && pickEffective([f], today)).map((f) => f.included_km))].sort((a, b) => a - b);

  const sections: InfoSection[] = [
    {
      id: "outstation", title: "Outstation trips",
      body: (
        <>
          <p>We measure the road from your pickup point to your destination. The vehicle then has to come back to Bengaluru, so your fare covers the road there and back at the vehicle&apos;s rate per km. It is the same when you only need a drop.</p>
          <FareSum />
          {hasMinimum && <p>Some vehicles have a minimum km for each day of the trip. When your route is shorter than that, the fare is worked out on the minimum.</p>}
          <p>Sightseeing, detours and extra stops add km. Each extra km is charged at the rate shown with your fare.</p>
        </>
      ),
    },
    { id: "example", title: "An example on the map", body: <FareExample models={shown} pricing={pricing} /> },
    {
      id: "included", title: "What the fare covers",
      body: (
        <>
          <InAndOut
            inside={included.map((name) => ({ name }))}
            outside={[
              { name: "Driver bata", note: "The driver's allowance for each day of the trip." },
              ...(hasNight ? [{ name: "Driver night allowance", note: "For each night the driver is away with you." }] : []),
              { name: "Toll", note: "At the toll plazas on your route." },
              { name: "Parking", note: "Wherever the vehicle has to pay to park." },
              { name: "State permit", note: permits.length ? `When your route enters another state. The ${andList(permits)} permit is already in your fare.` : "When your route enters another state." },
              { name: "GST", note: "Where it applies. It has its own line in your fare." },
            ]}
          />
          <p>You pay toll, parking and {permits.length ? "any permit not in your fare" : "permits"} during the trip, or we add them to your final invoice.</p>
        </>
      ),
    },
    {
      id: "local", title: "Local hire",
      body: (
        <>
          <p>Trips inside the city are booked as a package with a set number of hours and km. Waiting time counts toward the hours. If you go past either limit, extra hours and extra km are added at the rates shown with the package.</p>
          {booking.localPackages.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Local packages">
              {booking.localPackages.map((p) => <li key={p.label} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink tabular-nums">{p.hours} hours, {p.km} km</li>)}
            </ul>
          )}
        </>
      ),
    },
    {
      id: "airport", title: "Airport transfers",
      body: ranges.length > 0
        ? (
          <>
            <p>Airport pickups and drops are priced by the road distance between the airport and your place. Each vehicle has a price for each range of km, and a pickup costs the same as a drop.</p>
            <ul className="flex flex-wrap gap-2" aria-label="Km ranges">
              {ranges.map((km, i) => <li key={km} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink tabular-nums">{airportRangeLabel(km, ranges[i - 1] ?? null)}</li>)}
            </ul>
            <p>For a place farther than {ranges.at(-1)} km from the airport, we reply with the price.</p>
          </>
        )
        : <p>Tell us the terminal, the time, and where in the city we pick you up or drop you. We check the route and reply with the price.</p>,
    },
    {
      id: "paying", title: "When you pay",
      body: (
        <>
          <Steps steps={[
            { title: "Send your request", body: "You pay nothing to ask for a vehicle." },
            { title: "Pay the advance", body: "Once the vehicle is confirmed, we ask for an advance and send an invoice for it." },
            { title: "Travel", body: "Before you leave, we send the vehicle number and the driver's name and mobile." },
            { title: "Pay the balance", body: "The final invoice has the agreed price and any extras, less your advance." },
          ]} />
          <p>You can pay by UPI. Ask us if you need another way to pay.</p>
        </>
      ),
    },
    {
      id: "changes", title: "When a fare can change",
      body: <p>The fare on the website is an estimate until we confirm your booking. We check the distance again with your exact pickup point. If you change the date, the vehicle or the route, we work out the fare again.</p>,
    },
    ...(rated.length ? [{
      id: "rates", title: "Current rates",
      body: <><p>These are the rates in use today. Each vehicle&apos;s page has the full list. <TextLink href="/fleet">See the fleet</TextLink></p><TariffTable models={rated} pricing={pricing} /></>,
    }] : []),
  ];

  return (
    <>
      <InfoHero
        path="/pricing-policy" name={text.name} eyebrow="Policies" title={text.heading}
        lead={text.summary}
        facts={[
          { icon: Route, value: "Per km", label: "Outstation trips, by road distance" },
          { icon: Clock, value: "Hours and km", label: "Local hire, as a package" },
          { icon: Wallet, value: "No payment", label: "Needed to send a booking request" },
        ]}
      />
      <InfoBody sections={sections} />
      <FaqList faqs={FAQS} heading="Questions about fares" />
      <PolicyLinks current="/pricing-policy" />
      <CtaBand heading="See the fare for your trip" text="Enter your route and dates, or call us and we work it out with you." site={site} />
      <JsonLd data={faqJsonLd(FAQS)} />
    </>
  );
}
