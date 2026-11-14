import { SectionHeading } from "@/components/ui/misc";
import type { HomeSection, Service } from "@/modules/content/types";
import { ServicesAccordion } from "./services-accordion";

export function ServicesSection({ section, services }: { section: HomeSection; services: Service[] }) {
  const items = services.slice(0, section.max_items);
  if (!items.length) return null;
  return (
    <section className="section container-x" aria-labelledby="services-h">
      <SectionHeading eyebrow="Services" title={<span id="services-h">{section.heading}</span>} subtitle={section.subheading} />
      <ServicesAccordion items={items} />
    </section>
  );
}
