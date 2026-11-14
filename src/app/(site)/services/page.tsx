import type { Metadata } from "next";
import { Keywords } from "@/components/ui/keywords";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/components/cms/page-view";
import { vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { absoluteUrl } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "@/modules/cms/seo";
import { getServices } from "@/modules/content/queries";

export const revalidate = 3600;

const H1 = "Tempo Traveller & Urbania Services in Bangalore";
const TITLE = "Tempo Traveller Services in Bangalore";
const DESCRIPTION =
  "Wedding transport, corporate travel, outstation trips, weekend getaways, airport transfers and local sightseeing in Bangalore by Tempo Traveller and Force Urbania.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/services" },
  openGraph: { title: `${TITLE} | TTBooking.in`, description: DESCRIPTION, url: absoluteUrl("/services"), type: "website", siteName: "TTBooking.in", locale: "en_IN" },
};

/** Services hub: one card per service, each linking to its SEO landing page (services.link_href). */
export default async function ServicesPage() {
  const services = (await getServices()).filter((s) => s.link_href?.startsWith("/"));
  const crumbs = [{ name: "Home", path: "/" }, { name: "Services", path: "/services" }];

  return (
    <>
      <header className="page-hero">
        <div className="container-x pt-10 pb-12 sm:pt-14 sm:pb-16">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-4xl text-3xl leading-tight font-extrabold sm:text-5xl lg:text-6xl"><Keywords text={H1} /></h1>
          <p className="mt-4 max-w-3xl text-lg text-muted">
            Group travel for weddings, corporate trips, outstation journeys, weekend getaways and airport transfers, in air-conditioned Tempo Travellers and Force Urbania vans with a driver.
          </p>
        </div>
      </header>

      <section className="container-x py-12 sm:py-16" aria-label="All services">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <li key={s.id} className="flex">
              <SpotlightCard as="article" glowBorder className={`${vehicleCardSurface} flex w-full flex-col`}>
                <div className="relative aspect-[16/10] overflow-hidden bg-brand-50">
                  {s.image_url && (
                    <SmartImage src={s.image_url} alt="" fill priority={i < 3} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums shadow-sm backdrop-blur">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                {/* Not positioned, so the title link's overlay spans the whole card. */}
                <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
                  <h2 className="text-lg leading-snug font-semibold text-ink">
                    <Link href={s.link_href!} className="after:absolute after:inset-0 after:z-[4]">{s.title}</Link>
                  </h2>
                  {s.description && <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.description}</p>}
                  <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-brand-600" aria-hidden>
                    Explore service <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:rotate-45" />
                  </span>
                </div>
              </SpotlightCard>
            </li>
          ))}
        </ul>
      </section>

      <section className="container-x pb-12 sm:pb-16">
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-brand-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-2xl font-bold">Not sure which service fits?</h2>
            <p className="mt-1 text-muted">Tell us where and when, and we will show matching vehicles and fares.</p>
          </div>
          <Button asChild size="lg"><Link href="/book">Plan your trip <ArrowRight aria-hidden /></Link></Button>
        </div>
      </section>

      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: H1,
          itemListElement: services.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.title, url: absoluteUrl(s.link_href!) })),
        }}
      />
    </>
  );
}
