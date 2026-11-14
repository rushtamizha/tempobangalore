import Link from "next/link";
import { Keywords } from "@/components/ui/keywords";
import { ArrowRight, Check, MapPin, Route, Timer } from "lucide-react";
import { BookingForm } from "@/components/booking/booking-form";
import { FaqList } from "@/components/home/simple-sections";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { renderRichText } from "@/modules/cms/blog-html";
import type { Airport, BookingSettings, CmsPage, PageSection, VehicleModel, Category } from "@/modules/content/types";
import type { PricingData } from "@/modules/fares/engine";
import { ModelCard } from "./model-card";
import { TariffTable } from "./tariff-table";

export interface SectionCtx {
  page: CmsPage;
  models: VehicleModel[];
  categories: Category[];
  pricing: PricingData;
  airports: Airport[];
  booking: BookingSettings;
}

type Item = { title?: string; name?: string; body?: string; description?: string; image?: string; url?: string; alt?: string; duration?: string; label?: string; href?: string };
const arr = (v: unknown) => (Array.isArray(v) ? (v as Item[]) : []);
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

function selectModels(data: Record<string, unknown>, ctx: SectionCtx) {
  const slugs = (data.modelSlugs as string[] | undefined) ?? [];
  const cat = ctx.categories.find((c) => c.slug === data.categorySlug) ?? ctx.categories.find((c) => c.id === ctx.page.category_id);
  let ms = ctx.models.filter((m) => m.availability !== "hidden");
  if (slugs.length) ms = ms.filter((m) => slugs.includes(m.slug));
  else if (cat) ms = ms.filter((m) => m.category_id === cat.id);
  if (typeof data.minSeats === "number") ms = ms.filter((m) => m.seats >= (data.minSeats as number));
  if (typeof data.maxSeats === "number") ms = ms.filter((m) => m.seats <= (data.maxSeats as number));
  return ms;
}

const H = ({ children }: { children: React.ReactNode }) => children ? <h2 className="mb-5 text-2xl font-bold sm:text-3xl">{typeof children === "string" ? <Keywords text={children} /> : children}</h2> : null;

export function CmsSection({ section, ctx }: { section: PageSection; ctx: SectionCtx }) {
  const d = section.data ?? {};
  const wrap = (children: React.ReactNode, cls = "") => <section className={`container-x py-8 sm:py-10 ${cls}`}><H>{section.heading}</H>{children}</section>;

  switch (section.kind) {
    case "rich_text":
      return wrap(<div className="prose-tib max-w-3xl" dangerouslySetInnerHTML={{ __html: renderRichText(str(d.html) ?? "") }} />);
    case "gallery":
      return wrap(
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {arr(d.images).filter((i) => i.url).map((i, n) => (
            <div key={n} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-brand-50">
              <SmartImage src={i.url!} alt={i.alt ?? ""} fill sizes="(min-width:640px) 33vw, 50vw" className="object-cover" />
            </div>
          ))}
        </div>,
      );
    case "pricing_table":
      return wrap(<TariffTable models={selectModels(d, ctx)} pricing={ctx.pricing} />);
    case "vehicle_cards": {
      const ms = selectModels(d, ctx);
      return ms.length ? wrap(<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{ms.map((m) => <ModelCard key={m.id} model={m} pricing={ctx.pricing} />)}</div>) : null;
    }
    case "itinerary":
      return wrap(
        <ol className="relative max-w-3xl space-y-6 border-l-2 border-brand-100 pl-6">
          {arr(d.stops).map((s, i) => (
            <li key={i} className="relative">
              <span className="absolute top-0.5 -left-[33px] grid size-5 place-items-center rounded-full bg-brand-500 text-[10px] font-bold text-white">{i + 1}</span>
              <h3 className="font-semibold">{s.title}{s.duration && <span className="ml-2 text-sm font-normal text-muted">{s.duration}</span>}</h3>
              {s.description && <p className="mt-1 text-muted">{s.description}</p>}
            </li>
          ))}
        </ol>,
      );
    case "attractions":
      return wrap(
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {arr(d.items).map((a, i) => (
            <article key={i} className="card overflow-hidden">
              {a.image && <div className="relative aspect-[16/10]"><SmartImage src={a.image} alt={a.name ?? ""} fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover" /></div>}
              <div className="p-5"><h3 className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-brand-500" aria-hidden />{a.name}</h3>{a.description && <p className="mt-2 text-sm text-muted">{a.description}</p>}</div>
            </article>
          ))}
        </div>,
      );
    case "route_info": {
      const p = ctx.page;
      if (!p.route_verified) return null; // only show verified distance/time
      return wrap(
        <dl className="grid max-w-3xl gap-3 sm:grid-cols-3">
          <div className="card p-4"><dt className="flex items-center gap-2 text-xs text-muted"><Route className="size-4" aria-hidden />Route</dt><dd className="mt-1 font-semibold">{p.route_origin} → {p.route_destination}</dd></div>
          {p.route_distance_km && <div className="card p-4"><dt className="flex items-center gap-2 text-xs text-muted"><MapPin className="size-4" aria-hidden />Distance</dt><dd className="mt-1 font-semibold">≈ {p.route_distance_km} km</dd></div>}
          {p.route_duration_text && <div className="card p-4"><dt className="flex items-center gap-2 text-xs text-muted"><Timer className="size-4" aria-hidden />Drive time</dt><dd className="mt-1 font-semibold">{p.route_duration_text}</dd></div>}
        </dl>,
      );
    }
    case "faq":
      return <FaqList faqs={ctx.page.faqs} heading={section.heading} id={`faq-${section.id}`} />;
    case "internal_links":
      return wrap(
        <ul className="flex flex-wrap gap-2">
          {arr(d.links).filter((l) => l.href?.startsWith("/")).map((l) => (
            <li key={l.href}><Link href={l.href!} className="inline-flex rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-brand-300 hover:text-brand-700">{l.label}</Link></li>
          ))}
        </ul>,
      );
    case "cta":
      return (
        <section className="container-x py-8">
          <div className="flex flex-col items-start gap-4 rounded-3xl bg-brand-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div><h2 className="text-2xl font-bold">{str(d.title) ?? section.heading}</h2>{str(d.body) && <p className="mt-1 text-muted">{str(d.body)}</p>}</div>
            <Button asChild size="lg"><Link href={str(d.href)?.startsWith("/") ? str(d.href)! : "/book"}>{str(d.label) ?? "Get a quote"} <ArrowRight aria-hidden /></Link></Button>
          </div>
        </section>
      );
    case "benefits":
      return wrap(
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {arr(d.items).map((b, i) => (
            <li key={i} className="card p-5"><Check className="mb-3 size-6 text-brand-500" aria-hidden /><h3 className="font-semibold">{b.title}</h3>{b.body && <p className="mt-1 text-sm text-muted">{b.body}</p>}</li>
          ))}
        </ul>,
      );
    case "comparison": {
      const cols = (d.columns as string[] | undefined) ?? [];
      const rows = (d.rows as string[][] | undefined) ?? [];
      return wrap(
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-surface"><tr>{cols.map((c) => <th key={c} scope="col" className="px-4 py-3 text-left font-semibold">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => j === 0 ? <th key={j} scope="row" className="px-4 py-3 text-left font-semibold">{c}</th> : <td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    }
    case "booking_form": {
      const p = ctx.page;
      const initial = { tripType: p.prefill_trip_type ?? "round_trip", ...(p.route_destination ? { destination: { label: p.route_destination } } : {}), ...(p.route_origin ? { pickup: { label: p.route_origin } } : {}) };
      return wrap(<BookingForm initial={initial as never} airports={ctx.airports} booking={ctx.booking} />);
    }
    default:
      return null;
  }
}
