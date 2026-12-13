import Link from "next/link";
import { ArrowRight, ChevronDown, ExternalLink, Phone, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { PartnersMarquee } from "./partners-marquee";
import type { Faq, HomeSection, PageLink, Partner, SiteSettings } from "@/modules/content/types";
import { pagePath } from "@/modules/cms/seo";

export function FaqList({ faqs, heading, id = "faqs" }: { faqs: Faq[]; heading?: string | null; id?: string }) {
  if (!faqs.length) return null;
  return (
    <section className="section container-x max-w-4xl" aria-labelledby={`${id}-h`}>
      <SectionHeading eyebrow="FAQ" title={<span id={`${id}-h`}>{heading ?? "Frequently asked questions"}</span>} align="center" />
      <div className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
        {faqs.map((f) => (
          <details key={f.id} className="group px-5 py-1 sm:px-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              {f.question}
              <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-5 text-muted">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function GoogleReviews({ section, site }: { section: HomeSection; site: SiteSettings }) {
  if (!site.googleReviewsUrl) return null; // never show unverified ratings
  return (
    <section className="container-x py-8">
      <a href={site.googleReviewsUrl} target="_blank" rel="noopener noreferrer" className="card mx-auto flex max-w-xl items-center justify-between gap-4 p-5">
        <div>
          <p className="font-display text-lg font-bold">{section.heading ?? "Read our Google reviews"}</p>
          {site.googleRating && (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted">
              <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden /> {site.googleRating.value.toFixed(1)} from {site.googleRating.count} Google reviews
            </p>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">{section.cta_label ?? "See reviews"} <ExternalLink className="size-4" aria-hidden /></span>
      </a>
    </section>
  );
}

export function Partners({ section, partners }: { section: HomeSection; partners: Partner[] }) {
  if (!partners.length) return null;
  return (
    <section className="section container-x">
      <SectionHeading title={section.heading} align="center" />
      <PartnersMarquee partners={partners.slice(0, section.max_items)} />
    </section>
  );
}

const TYPE_LABEL: Record<string, string> = {
  route: "Popular routes", vehicle_category: "Vehicle types", vehicle: "Vehicles", location: "Locations", service: "Services", custom: "More", blog: "Travel guides",
};

export function SeoDirectory({ section, links }: { section: HomeSection; links: PageLink[] }) {
  const types = (section.config.types as string[] | undefined) ?? Object.keys(TYPE_LABEL);
  const perType = (section.config.perType as number | undefined) ?? section.max_items;
  const groups = types.map((t) => ({ t, items: links.filter((l) => l.type === t).slice(0, perType) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <section className="section bg-surface">
      <div className="container-x">
        <SectionHeading eyebrow="Explore" title={section.heading} />
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map((g) => (
            <nav key={g.t} aria-label={TYPE_LABEL[g.t]}>
              <h3 className="mb-3 font-sans text-sm font-semibold">{TYPE_LABEL[g.t]}</h3>
              <ul className="space-y-2 text-sm">
                {g.items.map((l) => <li key={l.slug}><Link href={pagePath(l)} className="text-muted hover:text-brand-600">{l.title}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The dark photo band that closes a page: what to do next, and the phone number. */
export function CtaBand({ heading, text, label = "Start booking", href = "/book", site }: { heading?: string | null; text?: string | null; label?: string; href?: string; site: SiteSettings }) {
  return (
    <section className="container-x py-12">
      {/* The same dark photo band as the reviews, kept as a rounded box so it stays apart from the dark footer. */}
      <div className="cta-band rounded-[2rem] px-6 py-12 sm:px-12 sm:py-14">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">{heading}</h2>
          {text && <p className="mt-3 text-base text-white/80 sm:text-lg">{text}</p>}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild size="lg" className="h-12 bg-white px-6 text-ink hover:bg-amber-50"><Link href={href}>{label} <ArrowRight aria-hidden /></Link></Button>
            <Button asChild size="lg" variant="ghost" className="h-12 bg-white/[0.07] px-6 text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/15 hover:text-white">
              <a href={`tel:${site.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call {site.phone}</a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ContactCta({ section, site }: { section: HomeSection; site: SiteSettings }) {
  return <CtaBand heading={section.heading} text={section.subheading} label={section.cta_label ?? undefined} href={section.cta_href ?? undefined} site={site} />;
}
