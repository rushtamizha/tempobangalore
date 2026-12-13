import type { Metadata } from "next";
import { Keywords } from "@/components/ui/keywords";
import Link from "next/link";
import { Phone } from "lucide-react";
import { SeatFilter } from "@/components/fleet/seat-filter";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/booking/booking-form";
import { Breadcrumbs } from "@/components/cms/page-view";
import { ModelCard } from "@/components/cms/model-card";
import { CmsSection } from "@/components/cms/sections";
import { TariffTable } from "@/components/cms/tariff-table";
import { FaqList } from "@/components/home/simple-sections";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { TextBlocks } from "@/components/ui/text-blocks";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, pageMetadata, siteMetadata } from "@/modules/cms/seo";
import { absoluteUrl } from "@/lib/utils";
import { shownModels } from "@/modules/content/fleet";
import { getAirports, getContextPage, getFleet, getGlobalFaqs, getPricing, getSettings } from "@/modules/content/queries";

export const revalidate = 3600;

export async function generateStaticParams() {
  const { categories } = await getFleet();
  return categories.map((c) => ({ category: c.slug }));
}

/** Every published category has a page. One with no vehicle on the site yet gives its fares on request. */
async function load(slug: string) {
  const { categories, models } = await getFleet();
  const category = categories.find((c) => c.slug === slug);
  if (!category) return null;
  const page = await getContextPage("category_id", category.id, "vehicle_category");
  return { category, categories, models: shownModels(category, models), page };
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const r = await load((await params).category);
  if (!r) return {};
  if (r.page) return pageMetadata({ ...r.page, canonical_url: r.page.canonical_url ?? `/fleet/${r.category.slug}` });
  return siteMetadata({
    title: r.category.page_heading || r.category.name,
    description: `${r.category.short_description ?? ""} ${r.category.seat_range ?? ""}. ${r.models.length ? "View seating options, tariff and book online." : "Fares are on request. Send your trip online or call us."}`.replace(/\s+/g, " ").trim(),
    path: `/fleet/${r.category.slug}`,
    image: r.category.image_url,
    imageAlt: r.category.name,
  });
}

// No searchParams here: reading them would render the page per request. The seat filter runs in the browser instead.
export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const r = await load(slug);
  if (!r) notFound();
  const [pricing, airports, { site, booking }, globalFaqs] = await Promise.all([getPricing(), getAirports(), getSettings(), getGlobalFaqs()]);
  const { category, page } = r;
  const seatOptions = [...new Set(r.models.map((m) => m.seats))].sort((a, b) => a - b);
  const faqs = page?.faqs.length ? page.faqs : globalFaqs;
  const crumbs = [{ name: "Home", path: "/" }, { name: "Fleet", path: "/fleet" }, { name: category.name, path: `/fleet/${category.slug}` }];

  return (
    <>
      {/* The heading and the text under it come from Admin → Vehicle Categories. */}
      <header className="page-hero">
        <div className="container-x pt-10 pb-12 sm:pt-14 sm:pb-16">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-4xl text-3xl leading-tight font-extrabold sm:text-5xl lg:text-6xl"><Keywords text={category.page_heading || category.name} /></h1>
          <TextBlocks text={category.short_description} className="mt-4 max-w-3xl space-y-2 text-lg text-muted" />
          <div className="mt-8"><BookingForm airports={airports} booking={booking} vehicleClass={category.slug} /></div>
        </div>
      </header>

      {r.models.length > 0 ? (
        <>
          <section className="container-x py-10" aria-labelledby="models-h">
            <SectionHeading title={<span id="models-h"><Keywords text={`${category.name} seating options`} /></span>} subtitle={category.seat_range ?? undefined} />
            <SeatFilter options={seatOptions} items={r.models.map((m) => ({ key: m.id, seats: m.seats, node: <ModelCard model={m} pricing={pricing} /> }))} />
          </section>

          <section id="tariff" className="container-x scroll-mt-20 py-6" aria-labelledby="tariff-h">
            <h2 id="tariff-h" className="mb-5 text-2xl font-bold sm:text-3xl"><Keywords text={`${category.name} tariff`} /></h2>
            <TariffTable models={r.models} pricing={pricing} />
          </section>
        </>
      ) : (
        // No vehicle of this type on the site yet: the trip form above still takes the enquiry with this class chosen.
        <section id="tariff" className="container-x scroll-mt-20 py-10" aria-labelledby="tariff-h">
          <SectionHeading title={<span id="tariff-h"><Keywords text={`${category.name} seating and fares`} /></span>} subtitle={category.seat_range ?? undefined} />
          <div className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="max-w-2xl">
              <p className="text-lg font-semibold text-ink">Fares on request</p>
              <p className="mt-1 text-muted">Send your route and dates with the form at the top of this page, or call us for a {category.name} fare.</p>
            </div>
            <Button asChild size="lg" className="h-12 shrink-0">
              <a href={`tel:${site.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call {site.phone}</a>
            </Button>
          </div>
        </section>
      )}

      {category.description?.trim() && (
        <section className="container-x py-10" aria-labelledby="about-h">
          <h2 id="about-h" className="mb-5 text-2xl font-bold sm:text-3xl"><Keywords text={`About the ${category.name}`} /></h2>
          <TextBlocks text={category.description} className="max-w-3xl text-base leading-relaxed text-ink/80 sm:text-lg" />
        </section>
      )}

      {page?.sections.map((s) => (
        <CmsSection key={s.id} section={s} ctx={{ page, models: r.models, categories: r.categories, pricing, airports, booking }} />
      ))}

      <FaqList faqs={faqs} />
      <section className="container-x pb-10">
        <h2 className="mb-4 text-xl font-bold">Other vehicles</h2>
        <ul className="flex flex-wrap gap-2">
          {r.categories.filter((c) => c.id !== category.id).map((c) => <li key={c.id}><Link href={`/fleet/${c.slug}`} className="inline-flex rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-brand-300">{c.name}</Link></li>)}
        </ul>
      </section>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Service", name: `${category.name} rental`, serviceType: "Vehicle rental with driver", areaServed: "Bengaluru", url: absoluteUrl(`/fleet/${category.slug}`), provider: { "@id": absoluteUrl("/#business") } }} />
    </>
  );
}
