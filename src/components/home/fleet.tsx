import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { glass } from "@/components/fleet/category-card";
import { SectionHeading } from "@/components/ui/misc";
import { categoryCardData } from "@/modules/content/category-cards";
import type { PricingData } from "@/modules/fares/engine";
import type { Category, HomeSection, VehicleModel } from "@/modules/content/types";
import { FleetRow } from "./fleet-row";

/** Cards in the page itself; the row fetches the rest this many at a time as it nears its end. */
const BATCH = 3;

/**
 * Homepage fleet showcase: dark photo band (same treatment as page headers) with one white card per category, in the
 * order set in Admin → Vehicle Categories. The cards sit in a row that moves on by itself and has large Previous and
 * Next buttons, so nobody has to swipe across them. Every published category shows here: the page brings the first
 * three and the row loads the rest as it nears its end. Prices come from the live tariff; categories without
 * published rates, or with no vehicle yet, show "On request".
 */
export function FleetSection({ section, categories, models, pricing }: { section: HomeSection; categories: Category[]; models: VehicleModel[]; pricing: PricingData }) {
  if (!categories.length) return null;
  const first = categories.slice(0, BATCH).map((c) => categoryCardData(c, models, pricing));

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

        <FleetRow initial={first} total={categories.length} batch={BATCH} />
      </div>
    </section>
  );
}
