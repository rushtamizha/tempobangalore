import type { Metadata } from "next";
import { ModelCard } from "@/components/cms/model-card";
import { CategoryCard } from "@/components/fleet/category-card";
import { TariffTable } from "@/components/cms/tariff-table";
import { SectionHeading } from "@/components/ui/misc";
import { categoryCardData } from "@/modules/content/category-cards";
import { shownModels } from "@/modules/content/fleet";
import { getFleet, getPricing } from "@/modules/content/queries";
import { breadcrumbJsonLd, JsonLd, siteMetadata } from "@/modules/cms/seo";
import Link from "next/link";

export const revalidate = 3600;
export const metadata: Metadata = siteMetadata({
  title: "Tempo Traveller & Urbania Fleet and Tariff",
  description: "Tempo Traveller and Force Urbania fleet in Bangalore with seating options, amenities and current tariff for local, outstation and airport trips.",
  path: "/fleet",
});

export default async function FleetPage() {
  const [{ categories, models }, pricing] = await Promise.all([getFleet(), getPricing()]);
  // Cards in the first category are on screen at load, so their images get priority (LCP).
  const firstCategoryId = categories[0]?.id;
  return (
    <>
      <header className="page-hero">
        <div className="container-x pt-12 pb-4 sm:pt-16">
          <SectionHeading as="h1" eyebrow="Fleet" title="Tempo Traveller & Urbania Fleet and Tariff" subtitle="Seats, amenities and current fares for every vehicle, for local, outstation and airport trips" align="center" />
        </div>
      </header>
    <div className="container-x py-10 sm:py-14">
      {categories.map((c) => {
        const isFirst = c.id === firstCategoryId;
        const ms = shownModels(c, models);
        return (
          <section key={c.id} className="mb-14" aria-labelledby={`c-${c.slug}`}>
            <div className="mb-5 flex items-end justify-between gap-4">
              <h2 id={`c-${c.slug}`} className="text-2xl font-bold">{c.name} <span className="text-base font-medium text-muted">· {c.seat_range}</span></h2>
              <Link href={`/fleet/${c.slug}`} className="text-sm font-semibold text-brand-600">View {c.name} →</Link>
            </div>
            {ms.length > 0 ? (
              <>
                <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{ms.map((m, i) => <ModelCard key={m.id} model={m} pricing={pricing} priority={isFirst && i < 3} />)}</div>
                <TariffTable models={ms} pricing={pricing} />
              </>
            ) : (
              // No vehicle on the site yet: the type's own card, with its seat range and fares on request.
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <CategoryCard card={categoryCardData(c, models, pricing)} className="ring-line" imageSizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" />
              </div>
            )}
          </section>
        );
      })}
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Fleet", path: "/fleet" }])} />
    </div>
    </>
  );
}
