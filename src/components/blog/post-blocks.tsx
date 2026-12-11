import Link from "next/link";
import { ArrowRight, ArrowUpRight, BusFront, CalendarDays, Clock, Info, Lightbulb, MapPin, Route, TriangleAlert } from "lucide-react";
import { ModelCard } from "@/components/cms/model-card";
import { TariffTable } from "@/components/cms/tariff-table";
import { CategoryCard } from "@/components/fleet/category-card";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BOOKING_TEXT, bookingHref, bookingTitle, linkTarget, NOTE_LABELS, placeFacts, plainText, type Block, type BlockOf, type PostHeading } from "@/modules/cms/blog-blocks";
import { categoryCardData } from "@/modules/content/category-cards";
import type { Category, VehicleModel } from "@/modules/content/types";
import type { PricingData } from "@/modules/fares/engine";
import { InlineText } from "./inline-text";
import { PostTable } from "./post-table";

export interface PostCtx { categories: Category[]; models: VehicleModel[]; pricing: PricingData }

/** Text blocks share the article typography (.prose-tib). Places, vehicles and booking boxes are cards with their own styles. */
const PROSE = new Set<Block["type"]>(["heading", "paragraph", "list", "table", "image", "button", "quote", "note"]);
const LINKS = "[&_a]:font-medium [&_a]:text-brand-600 [&_a]:underline [&_a]:underline-offset-4";

/** A post's blocks in order. `headings` comes from postHeadings(blocks) and gives headings and places their ids. */
export function PostBlocks({ blocks, headings, ctx }: { blocks: Block[]; headings: PostHeading[]; ctx: PostCtx }) {
  const ids = new Map(headings.map((h) => [h.index, h.id]));
  // Runs of text blocks share one .prose-tib wrapper; card blocks sit between them, outside the typography.
  const runs: { prose: boolean; items: { block: Block; index: number }[] }[] = [];
  blocks.forEach((block, index) => {
    const prose = PROSE.has(block.type);
    const last = runs.at(-1);
    if (prose && last?.prose) last.items.push({ block, index });
    else runs.push({ prose, items: [{ block, index }] });
  });
  return (
    <div className="post-body">
      {runs.map((run) =>
        run.prose ? (
          <div key={run.items[0]!.index} className="prose-tib">
            {run.items.map(({ block, index }) => <TextBlock key={index} block={block} id={ids.get(index)} />)}
          </div>
        ) : (
          run.items.map(({ block, index }) => <CardBlock key={index} block={block} id={ids.get(index)} ctx={ctx} />)
        ),
      )}
    </div>
  );
}

const NOTE = {
  tip: { icon: Lightbulb, box: "border-emerald-200 bg-emerald-50/60", mark: "text-emerald-600" },
  info: { icon: Info, box: "border-brand-100 bg-brand-50/60", mark: "text-brand-600" },
  warning: { icon: TriangleAlert, box: "border-amber-200 bg-amber-50/70", mark: "text-amber-600" },
} as const;

function TextBlock({ block: b, id }: { block: Block; id?: string }) {
  switch (b.type) {
    case "heading": {
      const H = b.level === 2 ? "h2" : "h3";
      return <H id={id} className="scroll-mt-24">{plainText(b.text)}</H>;
    }
    case "paragraph":
      return <p><InlineText text={b.text} /></p>;
    case "list": {
      const L = b.ordered ? "ol" : "ul";
      return <L>{b.items.map((item, i) => <li key={i}><InlineText text={item} /></li>)}</L>;
    }
    case "table":
      return <PostTable block={b} />;
    case "image":
      return (
        <figure className="my-8">
          <SmartImage src={b.src} alt={b.alt} width={1200} height={800} sizes="(min-width: 1024px) 768px, 100vw" className="my-0 h-auto w-full rounded-2xl" />
          {b.caption && <figcaption className="mt-2 text-center text-sm text-muted">{b.caption}</figcaption>}
        </figure>
      );
    case "button": {
      const t = linkTarget(b.href);
      if (!t) return null;
      return (
        <p>
          {t.internal
            ? <Link href={t.href} className="cta-button">{b.label}</Link>
            : <a href={t.href} target="_blank" rel="noopener noreferrer" className="cta-button gap-1.5">{b.label} <ArrowUpRight className="size-4" aria-hidden /></a>}
        </p>
      );
    }
    case "quote":
      return (
        <blockquote>
          <p><InlineText text={b.text} /></p>
          {b.cite && <footer className="mt-2 text-sm text-muted not-italic">{b.cite}</footer>}
        </blockquote>
      );
    case "note": {
      const tone = NOTE[b.tone];
      return (
        <aside role="note" className={cn("my-8 flex gap-3 rounded-2xl border p-4 sm:p-5", tone.box)}>
          <tone.icon className={cn("mt-1 size-5 shrink-0", tone.mark)} aria-hidden />
          <div className="min-w-0">
            <p className="my-0 font-semibold text-ink">{b.title || NOTE_LABELS[b.tone]}</p>
            {b.text && <p className="mt-1 mb-0"><InlineText text={b.text} /></p>}
          </div>
        </aside>
      );
    }
    default:
      return null;
  }
}

function CardBlock({ block: b, id, ctx }: { block: Block; id?: string; ctx: PostCtx }) {
  switch (b.type) {
    case "place":
      return <PlaceCard block={b} id={id} />;
    case "vehicles":
      return <VehicleCards block={b} ctx={ctx} />;
    case "booking":
      return <BookingBox block={b} />;
    default:
      return null;
  }
}

const FACT_ICONS = { distance: Route, time: Clock, best: CalendarDays } as const;

/** One place in a guide: photo, name, quick facts, what to see, and an optional link to book a trip there. */
function PlaceCard({ block: b, id }: { block: BlockOf<"place">; id?: string }) {
  const facts = placeFacts(b);
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className="my-8 scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-white">
      {b.image && (
        <div className="relative aspect-[16/9] bg-surface">
          <SmartImage src={b.image} alt={b.name} fill sizes="(min-width: 1024px) 768px, 100vw" className="object-cover" />
        </div>
      )}
      <div className="p-5 sm:p-6">
        <h3 id={id ? `${id}-h` : undefined} className="flex items-start gap-2 text-xl font-semibold text-ink">
          <MapPin className="mt-1 size-5 shrink-0 text-brand-500" aria-hidden />
          {b.name}
        </h3>
        {facts.length > 0 && (
          <dl className="mt-4 flex flex-wrap gap-2">
            {facts.map((f) => {
              const Icon = FACT_ICONS[f.key];
              return (
                <div key={f.key} className="min-w-0 flex-1 basis-40 rounded-xl bg-surface px-3.5 py-2.5">
                  <dt className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-3.5" aria-hidden />{f.label}</dt>
                  <dd className="mt-0.5 text-sm font-medium text-ink">{f.value}</dd>
                </div>
              );
            })}
          </dl>
        )}
        {b.text && <p className={cn("mt-4 leading-relaxed text-ink/85", LINKS)}><InlineText text={b.text} /></p>}
        {b.book && (
          <Link href={bookingHref(b.name)} className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700">
            Book a trip to {b.name} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

/** Vehicle types as on the home page, or single vehicles as on the fleet pages, with live fares. */
function VehicleCards({ block: b, ctx }: { block: BlockOf<"vehicles">; ctx: PostCtx }) {
  const visible = ctx.models.filter((m) => m.availability !== "hidden");
  const cats = b.categories.length ? ctx.categories.filter((c) => b.categories.includes(c.slug)) : ctx.categories;
  const models = b.show === "models"
    ? (b.models.length ? visible.filter((m) => b.models.includes(m.slug)) : visible)
    : visible.filter((m) => cats.some((c) => c.id === m.category_id));
  if (b.show === "categories" ? !cats.length : !models.length) return null;
  return (
    <div className="my-8">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {b.show === "categories"
          ? cats.map((c) => (
            <CategoryCard key={c.id} card={categoryCardData(c, ctx.models, ctx.pricing)} className="ring-line"
              imageSizes="(min-width: 1024px) 384px, (min-width: 640px) 50vw, 100vw" />
          ))
          : models.map((m) => <ModelCard key={m.id} model={m} pricing={ctx.pricing} />)}
      </div>
      {b.fares && models.length > 0 && <div className="mt-5"><TariffTable models={models} pricing={ctx.pricing} /></div>}
    </div>
  );
}

function BookingBox({ block: b }: { block: BlockOf<"booking"> }) {
  return (
    <aside className="my-8 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex min-w-0 gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-100">
          <BusFront className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg font-bold text-ink">{bookingTitle(b)}</p>
          <p className="mt-1 text-sm text-muted">{b.text || BOOKING_TEXT}</p>
        </div>
      </div>
      <Button asChild className="shrink-0 max-sm:w-full">
        <Link href={bookingHref(b.to, b.trip)}>Check fares <ArrowRight aria-hidden /></Link>
      </Button>
    </aside>
  );
}
