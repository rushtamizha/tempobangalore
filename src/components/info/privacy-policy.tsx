import { Cookie, EyeOff, HandCoins } from "lucide-react";
import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { formatDate } from "@/lib/utils";
import { faqJsonLd, JsonLd } from "@/modules/cms/seo";
import { getSettings } from "@/modules/content/queries";
import { getSitePage } from "@/modules/content/site-pages-server";
import type { Faq } from "@/modules/content/types";
import { DetailTable, InfoBody, InfoHero, PolicyLinks, TextLink, type InfoSection } from "./parts";

/** The date at the top of this page. Change it whenever what we collect or who sees it changes. */
const PRIVACY_UPDATED = "2026-12-18";

const FAQS: Faq[] = [
  { id: "card", question: "Does this website ask for my card or UPI PIN?", answer: "No. There is no payment form on this website. We send you a UPI QR code for the advance once the vehicle is confirmed. Never share your UPI PIN or an OTP with anyone." },
  { id: "passengers", question: "Do I have to enter every passenger's name?", answer: "No. Passenger names and ages are optional." },
  { id: "delete", question: "Can you delete my details?", answer: "Yes. Call or email us with the mobile number you booked with and we delete your enquiry and contact details. Invoices and payment records stay in our accounts." },
];

export async function PrivacyPolicy() {
  const [{ site }, text] = await Promise.all([getSettings(), getSitePage("privacy-policy")]);
  // Only when Cloudflare's spam check is switched on for the forms.
  const spamCheck = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const sections: InfoSection[] = [
    {
      id: "collect", title: "What we collect and why",
      body: (
        <>
          <p>We collect only what you type into our forms or tell us on a call, and what we need to keep the forms safe.</p>
          <DetailTable head={["What we collect", "Why we need it"]} rows={[
            { name: "Name, mobile number and email (optional)", detail: "To reply to you, confirm the booking and send your quotation, invoices and receipts." },
            { name: "Pickup, destination, dates and group size", detail: "To work out the fare and plan the vehicle and driver." },
            { name: "Passenger names and ages", detail: "Optional. We keep them with your booking." },
            { name: "Company name, GSTIN and billing address", detail: "Only when you ask for an invoice in your company's name." },
            { name: "IP address and browser type", detail: "To stop spam and repeated requests on our forms." },
            { name: "Call and WhatsApp presses", detail: "The page, the website or ad that sent you, your town from your internet connection, and phone or computer. It shows us which pages and ads bring calls. Each visitor counts once, and we don't keep the IP address." },
          ]} />
        </>
      ),
    },
    {
      id: "sharing", title: "Who sees your details",
      body: (
        <>
          <p>We do not sell your details. These are the people and services that use them for your trip:</p>
          <DetailTable head={["Who", "What they see"]} rows={[
            { name: "Our team", detail: "Everything in your enquiry and booking." },
            { name: "The driver and the vehicle's owner on your trip", detail: "Your name, mobile number, pickup point and trip times." },
            { name: "The companies that run our website, database and email", detail: "They store and deliver the details for us." },
            { name: "Google Maps", detail: "The places you enter, to suggest addresses and measure the road. It does not get your name or number from us." },
            ...(spamCheck ? [{ name: "Cloudflare", detail: "Your IP address and browser, to check that a person is filling in the form." }] : []),
          ]} />
        </>
      ),
    },
    {
      id: "cookies", title: "Cookies",
      body: <p>One cookie remembers your enquiry for 7 days, so you can come back and finish the booking. Your browser also keeps the trip you typed until you close the tab, and the website or ad that sent you here for 30 days, so a later Call or WhatsApp press is counted under it. There are no advertising or analytics cookies on this website.</p>,
    },
    {
      id: "keeping", title: "How long we keep your details",
      body: <p>We keep enquiries so we can find your trip when you call again, and we delete yours when you ask. Bookings, invoices and payment records stay in our accounts.</p>,
    },
    {
      id: "choices", title: "See, correct or delete your details",
      body: <p>Email <TextLink href={`mailto:${site.email}`}>{site.email}</TextLink> or call <TextLink href={`tel:${site.phone.replace(/\s/g, "")}`}>{site.phone}</TextLink> and tell us what you want to see, correct or delete. Give us the mobile number you booked with, so we can find your details.</p>,
    },
    {
      id: "updates", title: "Changes to this policy",
      body: <p>When we change what we collect or who sees it, we change this page and the date at the top.</p>,
    },
  ];
  return (
    <>
      <InfoHero
        path="/privacy-policy" name={text.name} eyebrow={`Updated ${formatDate(PRIVACY_UPDATED)}`} title={text.heading}
        lead={text.summary}
        facts={[
          { icon: HandCoins, value: "Never sold", label: "We do not sell your details" },
          { icon: Cookie, value: "One cookie", label: "It remembers your enquiry for 7 days" },
          { icon: EyeOff, value: "No ad tracking", label: "No advertising or analytics cookies" },
        ]}
      />
      <InfoBody sections={sections} />
      <FaqList faqs={FAQS} heading="Questions about your details" />
      <PolicyLinks current="/privacy-policy" />
      <CtaBand heading="Questions about your data?" text={`Email ${site.email} or call us.`} label="Contact us" href="/contact" site={site} />
      <JsonLd data={faqJsonLd(FAQS)} />
    </>
  );
}
