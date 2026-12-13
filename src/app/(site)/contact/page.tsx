import type { Metadata } from "next";
import { ArrowUpRight, Mail, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { InfoHero, PolicyLinks } from "@/components/info/parts";
import { VisitUs } from "@/components/info/visit-us";
import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { faqJsonLd, JsonLd, siteMetadata } from "@/modules/cms/seo";
import { getSettings } from "@/modules/content/queries";
import type { Faq } from "@/modules/content/types";
import { BOOKING_RULES } from "@/modules/bookings/schemas";

export const revalidate = 3600;
export const metadata: Metadata = siteMetadata({
  title: "Contact Us for Tempo Traveller Bookings",
  description: "Call, WhatsApp or email TTBooking.in to book a Tempo Traveller or Force Urbania in Bangalore, or to change a booking you have made.",
  path: "/contact",
});

const FAQS: Faq[] = [
  { id: "soon", question: "I need a vehicle today. Can I still book?", answer: `Online requests need at least ${BOOKING_RULES.minLeadHours} hours' notice. For anything sooner, call us and we check what is free.` },
  { id: "change", question: "How do I change a booking?", answer: "Call or message us with your booking reference and the new date, vehicle or route. We check the vehicle and work out the fare again." },
  { id: "several", question: "We need more than one vehicle. How do we book?", answer: "Send one request per vehicle, or call us with the number of people and we suggest the sizes." },
  { id: "company", question: "Can the invoice be in our company's name?", answer: "Yes. Share the company name and GSTIN with us, and we issue the invoice in that name." },
];

const READY = [
  { title: "For a new trip", items: ["Pickup point and destination", "Pickup and return date and time", "Number of people travelling"] },
  { title: "For a booking you have", items: ["Your booking reference", "The name and mobile number on the booking", "What you want to change"] },
];

/** The three ways to reach us, as cards that overlap the header. Each whole card is the link. */
function Channel({ icon: Icon, title, value, href, action, tone }: { icon: LucideIcon; title: string; value: string; href: string; action: string; tone: string }) {
  const away = href.startsWith("http");
  return (
    <li>
      <a href={href} {...(away ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="group flex h-full flex-col rounded-3xl border border-line bg-white p-5 transition-colors hover:border-brand-200 sm:p-6">
        <span className="flex items-start justify-between">
          <span className={`grid size-12 place-items-center rounded-2xl ${tone}`}><Icon className="size-[22px]" aria-hidden /></span>
          <ArrowUpRight className="size-5 text-muted transition-transform duration-300 group-hover:rotate-45 group-hover:text-brand-600" aria-hidden />
        </span>
        <span className="mt-5 text-sm text-muted">{title}</span>
        <span className="mt-0.5 font-display text-xl font-bold break-all text-ink">{value}</span>
        <span className="mt-3 text-sm font-semibold text-brand-600">{action}</span>
      </a>
    </li>
  );
}

export default async function ContactPage() {
  const { site } = await getSettings();
  return (
    <>
      <InfoHero
        path="/contact" name="Contact Us" eyebrow="Contact us" title="Talk to our Bangalore team"
        lead="Get help choosing a vehicle, planning a route or changing a booking." overlap
      />
      <div className="container-x relative z-10 -mt-14 sm:-mt-16">
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Channel icon={Phone} title="Call" value={site.phone} href={`tel:${site.phone.replace(/\s/g, "")}`} action="Call now" tone="bg-brand-50 text-brand-600" />
          {site.whatsapp && <Channel icon={MessageCircle} title="WhatsApp" value={site.whatsapp} href={`https://wa.me/${site.whatsapp.replace(/\D/g, "")}`} action="Send a message" tone="bg-emerald-50 text-emerald-600" />}
          <Channel icon={Mail} title="Email" value={site.email} href={`mailto:${site.email}`} action="Write to us" tone="bg-amber-50 text-amber-600" />
        </ul>
      </div>

      <div className="container-x grid gap-5 pt-14 sm:pt-20 lg:grid-cols-2">
        <section aria-labelledby="office-h" className="flex flex-col">
          <h2 id="office-h" className="mb-5 text-2xl font-bold text-ink sm:text-[1.75rem]">Visit us</h2>
          <VisitUs site={site} className="flex-1" />
        </section>
        <section aria-labelledby="ready-h" className="flex flex-col">
          <h2 id="ready-h" className="mb-5 text-2xl font-bold text-ink sm:text-[1.75rem]">Have this ready</h2>
          <div className="flex-1 divide-y divide-line rounded-3xl border border-line bg-white">
            {READY.map((r) => (
              <div key={r.title} className="p-6 sm:p-8">
                <h3 className="font-sans text-base font-semibold text-ink">{r.title}</h3>
                <ol className="mt-4 space-y-3">
                  {r.items.map((x, i) => (
                    <li key={x} className="flex items-center gap-3.5 text-[15px] text-ink/80">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 tabular-nums" aria-hidden>{i + 1}</span>{x}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      </div>

      <FaqList faqs={FAQS} heading="Questions we can answer here" />
      <PolicyLinks heading="Read before you book" />
      <CtaBand heading="Know where you are going?" text="Enter your route and dates to see the vehicles and the fare." site={site} />
      <JsonLd data={faqJsonLd(FAQS)} />
    </>
  );
}
