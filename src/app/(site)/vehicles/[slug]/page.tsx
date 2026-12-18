import type { Metadata } from "next";
import { Keywords } from "@/components/ui/keywords";
import { notFound } from "next/navigation";
import { ArrowRight, Armchair, Check, Crown, Phone, ShieldCheck, Snowflake, Users, X } from "lucide-react";
import { Breadcrumbs } from "@/components/cms/page-view";
import { ModelCard } from "@/components/cms/model-card";
import { CmsSection } from "@/components/cms/sections";
import { FaqList } from "@/components/home/simple-sections";
import { VehicleGallery } from "@/components/fleet/vehicle-gallery";
import { VehiclePricing } from "@/components/fleet/vehicle-pricing";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { TextBlocks } from "@/components/ui/text-blocks";
import { LinkButton } from "@/components/ui/pending-buttons";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, pageMetadata, siteMetadata } from "@/modules/cms/seo";
import { getAirports, getContextPage, getFleet, getPricing, getSettings } from "@/modules/content/queries";
import { vehicleCover } from "@/modules/fares/engine";
import { permitStates } from "@/modules/fares/engine";
import { andList } from "@/lib/utils";

/** What outstation trips leave out, with the states whose permit is already in the fare. */
const permitNote = (states: string[]) => states.length
  ? `On outstation trips, driver bata, toll and parking are extra. The ${andList(states)} permit is in the fare, and any other state permit is extra.`
  : "On outstation trips, driver bata, toll, parking and state permit are extra.";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getFleet()).models.filter((m) => m.availability !== "hidden").map((m) => ({ slug: m.slug }));
}

async function load(slug: string) {
  const { categories, models } = await getFleet();
  const model = models.find((m) => m.slug === slug && m.availability !== "hidden");
  if (!model) return null;
  const category = categories.find((c) => c.id === model.category_id)!;
  const page = await getContextPage("model_id", model.id, "vehicle");
  return { model, category, categories, models, page };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await load((await params).slug);
  if (!r) return {};
  if (r.page) return pageMetadata({ ...r.page, canonical_url: r.page.canonical_url ?? `/vehicles/${r.model.slug}` });
  return siteMetadata({
    title: r.model.page_heading || r.model.name,
    description: `${r.model.name}: ${r.model.seats} seats, ${r.model.seating_layout ?? ""} ${r.model.is_ac ? "AC" : ""}. Amenities, tariff and online booking.`.replace(/\s+/g, " "),
    path: `/vehicles/${r.model.slug}`,
    image: r.model.images[0]?.url,
    imageAlt: r.model.images[0]?.alt,
  });
}

export default async function VehiclePage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await load((await params).slug);
  if (!r) notFound();
  const [pricing, airports, { booking, site }] = await Promise.all([getPricing(), getAirports(), getSettings()]);
  const { model, category, page } = r;
  const related = r.models.filter((m) => m.id !== model.id && m.availability !== "hidden" && (m.category_id === model.category_id || Math.abs(m.seats - model.seats) <= 4)).slice(0, 3);
  const crumbs = [{ name: "Home", path: "/" }, { name: category.name, path: `/fleet/${category.slug}` }, { name: model.name, path: `/vehicles/${model.slug}` }];
  const hero = model.images[0];
  const cover = vehicleCover(model);

  const phone = site.phone.replace(/\s/g, "");

  return (
    <>
      {/* Header: text only. The heading and the text under it come from the vehicle in Admin → Our vehicles. */}
      <header className="page-hero">
        <div className="container-x pt-8 pb-10 sm:pt-12 sm:pb-12">
          <Breadcrumbs items={crumbs} />
          <div className="mb-3 flex flex-wrap gap-2">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/20">{category.name}</span>
            {model.is_luxury && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-[#0b1220]"><Crown className="size-3" aria-hidden />Luxury</span>}
            {model.availability === "enquiry_only" && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-200 ring-1 ring-white/20">Available on enquiry</span>}
          </div>
          <h1 className="max-w-4xl text-[1.75rem] leading-tight font-extrabold sm:text-5xl"><Keywords text={model.page_heading || model.name} /></h1>
          <TextBlocks text={model.description} className="mt-3 max-w-3xl space-y-2 text-base text-muted sm:text-lg" />
        </div>
      </header>

      {/* Product area: photo slider (left, stays in view on desktop) + details and pricing (right) */}
      <section className="container-x py-8 sm:py-12" aria-label={`${model.name} photos, details and pricing`}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
          <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <VehicleGallery images={model.images} name={model.name} />
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {/* Summary */}
            <div className="panel p-5 sm:p-6">
              <p className="text-xs font-semibold text-brand-600">{category.name}</p>
              <h2 className="text-xl font-bold sm:text-2xl">{model.name}</h2>
              <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                {[
                  { icon: Users, k: "Seats", v: String(model.seats) },
                  { icon: Snowflake, k: "Climate", v: model.is_ac ? "AC" : "Non-AC" },
                  { icon: Armchair, k: "Layout", v: model.seating_layout ?? "—" },
                ].map(({ icon: Icon, k, v }) => (
                  <div key={k} className="flex items-center justify-between gap-3 rounded-xl bg-surface/80 p-3 ring-1 ring-line/60 sm:block">
                    <dt className="flex items-center gap-1 text-[11px] text-muted"><Icon className="size-3.5 text-brand-500" aria-hidden />{k}</dt>
                    <dd className="text-right text-sm leading-snug font-bold sm:mt-1 sm:text-left">{v}</dd>
                  </div>
                ))}
              </dl>
              {model.amenities.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Amenities">
                  {model.amenities.map((a) => <li key={a} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium ring-1 ring-line"><Check className="size-3 text-emerald-600" aria-hidden />{a}</li>)}
                </ul>
              )}
            </div>

            {/* Outstation + local packages (+ airport) */}
            <section aria-labelledby="pricing-h">
              <h2 id="pricing-h" className="sr-only">{model.name} tariff</h2>
              <VehiclePricing modelId={model.id} pricing={pricing} stacked />
            </section>

            {/* Actions */}
            <div className="panel space-y-3 p-5">
              <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr]">
                <LinkButton href="/book" size="lg" className="w-full">Book this vehicle <ArrowRight aria-hidden /></LinkButton>
                <Button asChild size="lg" variant="outline" className="w-full"><a href={`tel:${phone}`} aria-label={`Call ${site.phone}`}><Phone aria-hidden /> Call now</a></Button>
              </div>
              <p className="flex items-start gap-1.5 text-xs text-muted"><ShieldCheck className="mt-px size-3.5 shrink-0 text-emerald-600" aria-hidden />No advance payment to request. {permitNote(permitStates(pricing.permits, model.id))}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Inclusions & exclusions */}
      {(model.inclusions.length > 0 || model.exclusions.length > 0) && (
        <section className="container-x pb-12 sm:pb-16" aria-labelledby="incl-h">
          <SectionHeading eyebrow="What's covered" title={<span id="incl-h">Inclusions & exclusions</span>} subtitle="What your fare covers and what is charged separately on the trip." />
          <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
            <section className="tone-included rounded-2xl">
              <header className="flex items-center gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-emerald-200 ring-1 ring-white/15"><Check className="size-5" strokeWidth={2.5} aria-hidden /></span>
                <div>
                  <h3 className="text-base font-semibold text-white">Included in the fare</h3>
                  <p className="text-xs text-emerald-100/75">Covered in the price you see</p>
                </div>
              </header>
              <ul className="divide-y divide-white/10 px-5 sm:px-6">
                {cover.included.map((i) => <li key={i} className="flex items-center gap-3 py-3.5 text-sm font-medium text-white"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-emerald-200"><Check className="size-3" strokeWidth={3} aria-hidden /></span>{i}</li>)}
                {!cover.included.length && <li className="py-3.5 text-sm text-emerald-100/80">Shown in your fare breakdown.</li>}
              </ul>
            </section>
            <section className="tone-excluded rounded-2xl">
              <header className="flex items-center gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-rose-200 ring-1 ring-white/15"><X className="size-5" strokeWidth={2.5} aria-hidden /></span>
                <div>
                  <h3 className="text-base font-semibold text-white">Not included</h3>
                  <p className="text-xs text-rose-100/75">Paid separately on the trip</p>
                </div>
              </header>
              <ul className="divide-y divide-white/10 px-5 sm:px-6">
                {cover.extra.map((i) => <li key={i} className="flex items-center gap-3 py-3.5 text-sm font-medium text-white"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-rose-400/20 text-rose-200"><X className="size-3" strokeWidth={3} aria-hidden /></span>{i}</li>)}
              </ul>
            </section>
          </div>
        </section>
      )}

      {page?.sections.map((s) => <CmsSection key={s.id} section={s} ctx={{ page, models: r.models, categories: r.categories, pricing, airports, booking }} />)}
      {page && <FaqList faqs={page.faqs} />}
      {related.length > 0 && (
        <section className="border-t border-line/70 bg-surface/50">
          <div className="container-x py-12 sm:py-16">
          <SectionHeading eyebrow="You may also like" title="Related vehicles" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((m) => <ModelCard key={m.id} model={m} pricing={pricing} />)}</div>
          </div>
        </section>
      )}
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      {page?.faqs.length ? <JsonLd data={faqJsonLd(page.faqs)} /> : null}
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Vehicle", name: model.name, description: model.description ?? undefined, image: hero?.url, vehicleSeatingCapacity: model.seats, category: category.name }} />
    </>
  );
}
