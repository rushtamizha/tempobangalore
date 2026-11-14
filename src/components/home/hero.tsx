import { BadgeCheck, BadgeIndianRupee, Headset, ShieldCheck, Sparkles, Star } from "lucide-react";
import { Keywords } from "@/components/ui/keywords";
import { HeroBooking } from "@/components/booking/hero-booking";
import { heroFolderImages } from "@/lib/hero-images";
import { HeroSlides } from "./hero-slides";

import type { Airport, BookingSettings, Category, HomeSection, SiteSettings, VehicleModel } from "@/modules/content/types";

export function Hero({ section, site, airports, booking, fleet }: {
  section: HomeSection; site: SiteSettings; airports: Airport[]; booking: BookingSettings; fleet: { categories: Category[]; models: VehicleModel[] };
}) {
  const image = section.background_image_url || site.heroImageUrl;
  // Slides are set in Admin → Homepage → Hero (config.slides); fall back to the hero image plus fleet photos.
  const configured = ((section.config.slides as (string | { url: string })[] | undefined) ?? []).map((s) => (typeof s === "string" ? s : s.url)).filter(Boolean);
  const slides = configured.length ? configured : heroFolderImages().length ? heroFolderImages() : [image, "/images/tempo-traveller.svg", "/images/urbania.svg", "/images/svc-outstation.svg"];
  const trust = [
    site.googleRating && { icon: Star, title: `${site.googleRating.value.toFixed(1)} on Google`, body: `${site.googleRating.count} reviews` },
    { icon: BadgeIndianRupee, title: "Transparent fares", body: "Full breakdown before you submit" },
    { icon: ShieldCheck, title: "No advance payment", body: "Request first, pay after confirmation" },
    { icon: BadgeCheck, title: "Confirmed by our team", body: "Availability checked for every trip" },
    { icon: Headset, title: "Talk to a person", body: site.hours },
  ].filter(Boolean).slice(0, 4) as { icon: typeof Star; title: string; body: string }[];
  const heading = section.heading ?? "Tempo Traveller & Urbania Rental in Bangalore";
  return (
    <section className="relative isolate overflow-hidden bg-ink text-white">
      <div className="absolute inset-0 -z-10">
        {/* True LCP element: priority + fetchPriority high, fixed aspect so no CLS */}
        <HeroSlides images={slides} />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/45 to-ink/85" />
        <div className="absolute inset-x-0 top-0 h-2/3 bg-[radial-gradient(ellipse_at_top,rgb(11_18_32/0.45),transparent_70%)]" />
              </div>
      <div className="container-x pt-14 pb-16 sm:pt-20 lg:pt-28 lg:pb-24">
        <div className="mx-auto max-w-4xl text-center">
          <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium tracking-wide text-white/80 backdrop-blur">
            <Sparkles className="size-3.5 text-amber-300" aria-hidden /> Outstation · Airport · Weddings · Corporate
          </p>
          <h1 className="on-dark text-[2.3rem] leading-[1.05] font-extrabold sm:text-6xl lg:text-7xl">
            <Keywords text={heading} />
          </h1>
          {section.subheading && <p className="mx-auto mt-5 max-w-2xl text-base text-white/70 sm:text-lg">{section.subheading}</p>}
        </div>
        <div className="relative mx-auto mt-10 max-w-6xl text-ink lg:mt-14">
          <HeroBooking airports={airports} booking={booking} categories={fleet.categories} models={fleet.models.filter((m) => m.availability !== "hidden")} />
        </div>
      </div>
      {/* Trust bar */}
      <div className="border-t border-white/10 bg-white/[0.04] backdrop-blur-sm">
        <ul className="container-x grid grid-cols-1 gap-px sm:grid-cols-2 lg:grid-cols-4">
          {trust.map((t) => (
            <li key={t.title} className="flex items-center gap-3 py-3 sm:py-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-300/10 text-amber-300 ring-1 ring-amber-300/20">
                <t.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">{t.title}</span>
                <span className="block truncate text-xs text-white/60">{t.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
