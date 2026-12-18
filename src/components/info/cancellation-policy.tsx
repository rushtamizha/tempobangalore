import { CalendarCheck2, CalendarX2, MessageCircle } from "lucide-react";
import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { cn } from "@/lib/utils";
import { faqJsonLd, JsonLd } from "@/modules/cms/seo";
import { cancellationRule } from "@/modules/content/policy";
import { getSettings } from "@/modules/content/queries";
import { getSitePage } from "@/modules/content/site-pages-server";
import type { Faq, SiteSettings } from "@/modules/content/types";
import { InfoBody, InfoHero, PolicyLinks, Steps, TextLink, type InfoSection } from "./parts";

const telHref = (site: SiteSettings) => `tel:${site.phone.replace(/\s/g, "")}`;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The time from booking to pickup in two parts: the free one, and the one with a charge. */
function CancelTimeline({ hours, charge }: { hours: number; charge: string }) {
  const parts = [
    { from: "You book", title: "Free cancellation", text: `Until ${hours} hours before pickup`, bar: "bg-emerald-500", dot: "ring-emerald-500 bg-emerald-500" },
    { from: `${hours} hours before pickup`, title: `A charge of up to ${charge}`, text: "Until the pickup time", bar: "bg-amber-400", dot: "ring-amber-400 bg-amber-400" },
  ];
  return (
    <div className="rounded-3xl border border-line bg-white p-5 sm:p-8">
      <ol className="grid grid-cols-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto]">
        {parts.map((p) => (
          <li key={p.title} className="relative pb-9 pl-9 sm:pt-9 sm:pr-6 sm:pb-0 sm:pl-0">
            <span className={cn("absolute top-2 bottom-0 left-2 w-1 sm:top-2 sm:right-0 sm:bottom-auto sm:left-0 sm:h-1 sm:w-auto", p.bar)} aria-hidden />
            <span className={cn("absolute top-0 left-0 size-5 rounded-full border-4 border-white ring-2", p.dot)} aria-hidden />
            <p className="text-sm font-medium text-muted">{p.from}</p>
            <p className="mt-1 font-display text-xl leading-snug font-bold text-ink">{p.title}</p>
            <p className="mt-1 text-sm text-muted">{p.text}</p>
          </li>
        ))}
        <li className="relative pl-9 sm:pt-9 sm:pl-0">
          <span className="absolute top-0 left-0 size-5 rounded-full border-4 border-white bg-ink ring-2 ring-ink" aria-hidden />
          <p className="text-sm font-semibold text-ink">Pickup</p>
        </li>
      </ol>
    </div>
  );
}

export async function CancellationPolicy() {
  const [{ site }, text] = await Promise.all([getSettings(), getSitePage("cancellation-policy")]);
  const rule = cancellationRule(site.cancellationTerms);
  const days = rule && rule.hours % 24 === 0 && rule.hours < 168 ? rule.hours / 24 : 0;

  const faqs: Faq[] = [
    ...(rule ? [{
      id: "when", question: "When does free cancellation end?",
      answer: `${rule.hours} hours before the pickup time in your booking.${days ? ` For a pickup on Saturday at 6 AM, that is ${DAYS[(6 - days + 7) % 7]} at 6 AM.` : ""}`,
    }, {
      id: "amount", question: "How much will I pay if I cancel later than that?",
      answer: `Up to ${rule.charge}, which depends on the vehicle you booked. Call us with your booking reference and we tell you the amount before you cancel.`,
    }] : []),
    { id: "request", question: "Does it cost anything to withdraw a request you haven't confirmed?", answer: "No. A booking request is free to send and free to withdraw." },
    { id: "date", question: "Can I move my booking to another date?", answer: "Yes, if the vehicle is free on the new date. Call us with your booking reference. We check the vehicle and work out the fare again." },
  ];

  const sections: InfoSection[] = [
    {
      id: "charges", title: "What it costs to cancel",
      body: (
        <>
          {rule && <CancelTimeline hours={rule.hours} charge={rule.charge} />}
          <p>{site.cancellationTerms}</p>
        </>
      ),
    },
    {
      id: "how", title: "How to cancel",
      body: (
        <Steps steps={[
          { title: "Find your booking reference", body: "It is in the email we sent when you booked, and on your booking page." },
          { title: "Tell us", body: <>Call <TextLink href={telHref(site)}>{site.phone}</TextLink>{site.whatsapp && <>, <TextLink href={`https://wa.me/${site.whatsapp.replace(/\D/g, "")}`}>send a WhatsApp message</TextLink></>} or email <TextLink href={`mailto:${site.email}`}>{site.email}</TextLink>.</> },
          { title: "We close the booking", body: "Our team confirms the cancellation and the charge, if there is one." },
        ]} />
      ),
    },
    {
      id: "refunds", title: "If you have paid an advance",
      body: <p>When you cancel in the free period there is no charge, so we return the advance you paid. When a charge applies, we take it from the advance and return the rest. Ask us for the refund date when you cancel.</p>,
    },
    {
      id: "change", title: "Changing your trip instead",
      body: <p>You can ask for another date, a different vehicle or a new route without cancelling. Tell us as early as you can. We check that the vehicle is free and work out the fare again.</p>,
    },
    {
      id: "declined", title: "If we can't take your request",
      body: <p>We check the vehicle before we confirm a booking, and we ask for an advance only after that. If nothing is free for your dates, we tell you and you can ask about another vehicle or date.</p>,
    },
  ];

  return (
    <>
      <InfoHero
        path="/cancellation-policy" name={text.name} eyebrow="Policies" title={text.heading}
        lead={text.summary}
        facts={rule ? [
          { icon: CalendarCheck2, value: "Free", label: `Up to ${rule.hours} hours before pickup` },
          { icon: CalendarX2, value: `Up to ${rule.charge}`, label: `Within ${rule.hours} hours of pickup` },
          { icon: MessageCircle, value: "Call, WhatsApp or email", label: "With your booking reference" },
        ] : []}
      />
      <InfoBody sections={sections} />
      <FaqList faqs={faqs} heading="Questions about cancelling" />
      <PolicyLinks current="/cancellation-policy" />
      <CtaBand heading="Need to change a booking?" text="Have your booking reference ready when you call." label="Contact us" href="/contact" site={site} />
      <JsonLd data={faqJsonLd(faqs)} />
    </>
  );
}
