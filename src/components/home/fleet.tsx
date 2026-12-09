import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CategoryCard, glass } from "@/components/fleet/category-card";
import { SectionHeading } from "@/components/ui/misc";
import type { PricingData } from "@/modules/fares/engine";
import type { Category, HomeSection, VehicleModel } from "@/modules/content/types";

/**
 * Homepage fleet showcase: dark photo band (same treatment as page headers) with one white card per category.
 * Prices come from the live tariff; categories without published rates show "On request".
 */
export function FleetSection({ section, categories, models, pricing }: { section: HomeSection; categories: Category[]; models: VehicleModel[]; pricing: PricingData }) {
  const wanted = (section.config.categories as string[] | undefined) ?? [];
  const cats = (wanted.length ? categories.filter((c) => wanted.includes(c.slug)) : categories).slice(0, section.max_items);
  if (!cats.length) return null;

  return (
    <section className="page-hero section" aria-labelledby="fleet-h">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading eyebrow="Fleet & tariff" title={<span id="fleet-h">{section.heading}</span>} subtitle={section.subheading} />
          {section.cta_href && (
            <Link href={section.cta_href} className={`mb-8 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-colors hover:bg-white/15 sm:mb-10 ${glass}`}>
              {section.cta_label ?? "View full fleet"} <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>

        <div className={`grid gap-5 sm:gap-6 ${cats.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {cats.map((c) => <CategoryCard key={c.id} category={c} models={models} pricing={pricing} />)}
        </div>
      </div>
    </section>
  );
}
