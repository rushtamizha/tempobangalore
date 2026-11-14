import Link from "next/link";
import { Keywords } from "@/components/ui/keywords";
import { ChevronRight } from "lucide-react";
import { BookingForm } from "@/components/booking/booking-form";
import { FaqList } from "@/components/home/simple-sections";
import { SmartImage } from "@/components/site/smart-image";
import { renderRichText } from "@/modules/cms/blog-html";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, pagePath, serviceJsonLd } from "@/modules/cms/seo";
import type { CmsPage, PageLink, SiteSettings } from "@/modules/content/types";
import { CmsSection, type SectionCtx } from "./sections";

export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={it.path} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" aria-hidden />}
            {i === items.length - 1 ? <span aria-current="page" className="text-ink">{it.name}</span> : <Link href={it.path} className="hover:text-brand-600">{it.name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const WITH_FORM = new Set(["route", "location", "service", "vehicle_category", "vehicle", "custom"]);

export function CmsPageView({ page, ctx, site, related, preview }: { page: CmsPage; ctx: SectionCtx; site: SiteSettings; related: PageLink[]; preview?: boolean }) {
  const crumbs = [
    { name: "Home", path: "/" },
    ...(page.type === "service" ? [{ name: "Services", path: "/services" }] : []),
    { name: page.title, path: pagePath(page) },
  ];
  const hasFormSection = page.sections.some((s) => s.kind === "booking_form");
  const hasFaqSection = page.sections.some((s) => s.kind === "faq");
  const initial = { tripType: page.prefill_trip_type ?? "round_trip", ...(page.route_destination ? { destination: { label: page.route_destination } } : {}) };

  return (
    <article>
      {preview && <div className="bg-amber-100 py-2 text-center text-sm font-semibold text-amber-900">Preview only. This page is not published.</div>}
      <header className="page-hero">
        {page.hero_image_url && (
          <div className="absolute inset-0 z-[-1]">
            <SmartImage src={page.hero_image_url} alt="" fill priority fetchPriority="high" sizes="100vw" className="object-cover opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-b from-ink/50 via-ink/70 to-ink" />
          </div>
        )}
        <div className="container-x pt-10 pb-12 sm:pt-14 sm:pb-16">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-4xl text-3xl leading-tight font-extrabold sm:text-5xl lg:text-6xl"><Keywords text={page.h1} /></h1>
          {page.intro && <p className="mt-4 max-w-3xl text-lg text-muted">{page.intro}</p>}
          {WITH_FORM.has(page.type) && !hasFormSection && (
            <div className="mt-8"><BookingForm initial={initial as never} airports={ctx.airports} booking={ctx.booking} /></div>
          )}
        </div>
      </header>

      {page.body && (
        <div className="container-x py-6">
          <div className="prose-tib max-w-3xl" dangerouslySetInnerHTML={{ __html: renderRichText(page.body) }} />
        </div>
      )}
      {page.sections.map((s) => <CmsSection key={s.id} section={s} ctx={ctx} />)}
      {!hasFaqSection && <FaqList faqs={page.faqs} />}

      {related.length > 0 && (
        <section className="container-x py-10">
          <h2 className="mb-4 text-xl font-bold">{page.type === "service" ? "Other services" : "Related"}</h2>
          <ul className="flex flex-wrap gap-2">
            {related.map((r) => <li key={r.slug}><Link href={pagePath(r)} className="inline-flex rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-brand-300">{r.title}</Link></li>)}
          </ul>
        </section>
      )}

      {!preview && (
        <>
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
          <JsonLd data={serviceJsonLd(page, site)} />
          {/* Extra schema written in the page editor sits next to the automatic Service schema. */}
          {page.structured_data != null && <JsonLd data={page.structured_data} />}
          {page.faqs.length > 0 && <JsonLd data={faqJsonLd(page.faqs)} />}
        </>
      )}
    </article>
  );
}
