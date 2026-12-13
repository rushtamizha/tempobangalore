import { ArrowLeft, CalendarDays, Clock, UserRound } from "lucide-react";
import Link from "next/link";
import { BlogCard } from "@/components/blog/blog-card";
import { PostBlocks } from "@/components/blog/post-blocks";
import { BookingForm } from "@/components/booking/booking-form";
import { FAQ_ID, FAQ_TITLE, PostFaqs, ShareLinks, TableOfContents, TripCard, type TocItem } from "@/components/blog/post-parts";
import { Breadcrumbs } from "@/components/cms/page-view";
import { CmsSection } from "@/components/cms/sections";
import { SmartImage } from "@/components/site/smart-image";
import { Keywords } from "@/components/ui/keywords";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { absoluteUrl, cn, formatDate, slugify } from "@/lib/utils";
import { plainText, postHeadings, readBlocks, wordCount, type BlockOf } from "@/modules/cms/blog-blocks";
import { enhanceTables, optimizeImages } from "@/modules/cms/blog-html";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, pagePath, serviceJsonLd } from "@/modules/cms/seo";
import { getAirports, getFleet, getPageLinks, getPricing, getSettings } from "@/modules/content/queries";
import type { CmsPage } from "@/modules/content/types";

/** Older posts are HTML: give their h2 and h3 ids and collect a table of contents. */
function withToc(html: string) {
  const toc: TocItem[] = [];
  const out = html.replace(/<h([23])>(.*?)<\/h\1>/g, (_, l: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "");
    const id = slugify(text).slice(0, 60);
    toc.push({ id, text, level: l === "2" ? 2 : 3 });
    return `<h${l} id="${id}" class="scroll-mt-24">${inner}</h${l}>`;
  });
  return { html: out, toc };
}

/** A blog post. Posts live at /<slug>: the catch-all page route renders them, and /blog/<slug> redirects there. */
export async function BlogPostView({ page, preview }: { page: CmsPage; preview: boolean }) {
  const [{ site, booking }, airports, fleet, pricing, posts] = await Promise.all([getSettings(), getAirports(), getFleet(), getPricing(), getPageLinks(["blog"])]);

  // Posts written as blocks render from them. Older posts keep their HTML body and vehicle sections.
  const blocks = readBlocks(page.blocks);
  const legacy = blocks.length === 0;
  const headings = postHeadings(blocks);
  const old = legacy ? withToc(sanitizeRichText(page.body ?? "")) : null;
  const html = old ? optimizeImages(enhanceTables(old.html)) : "";
  const toc: TocItem[] = [...(old ? old.toc : headings), ...(page.faqs.length ? [{ id: FAQ_ID, text: FAQ_TITLE, level: 2 as const }] : [])];
  const bodyWords = old ? html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length : wordCount(blocks);
  const minutes = Math.max(1, Math.round((bodyWords + (page.intro ?? "").split(/\s+/).filter(Boolean).length) / 200));
  // The form at the top and the side box offer the trip the post itself offers, so a Coorg guide fills in Coorg.
  const trip = blocks.find((b): b is BlockOf<"booking"> => b.type === "booking");
  // Show "Updated" only when the post changed at least a day after publishing.
  const updated = page.published_at && Date.parse(page.updated_at) - Date.parse(page.published_at) > 86_400_000 ? page.updated_at : null;
  const related = posts.filter((p) => p.slug !== page.slug).slice(0, 3);
  const crumbs = [{ name: "Home", path: "/" }, { name: "Blogs", path: "/blog" }, { name: page.title, path: pagePath(page) }];
  const ctx = { page, models: fleet.models, categories: fleet.categories, pricing, airports, booking };

  return (
    <article className="pb-10">
      {preview && <div className="bg-amber-100 py-2 text-center text-sm font-semibold text-amber-900">Preview only, not published</div>}
      <header className="page-hero">
        {/* Full container width: header, text and content blocks all start at the same edge as the site logo. */}
        <div className="container-x pt-10 pb-12 sm:pt-14 sm:pb-16">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-3xl text-3xl leading-tight font-extrabold sm:text-5xl"><Keywords text={page.h1} /></h1>
          {page.intro && <p className="mt-4 max-w-2xl text-lg text-muted">{page.intro}</p>}
          <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            <li className="flex items-center gap-1.5"><UserRound className="size-4" aria-hidden />{page.author_name ?? site.name}</li>
            {page.published_at && (
              <li className="flex items-center gap-1.5">
                <CalendarDays className="size-4" aria-hidden /><time dateTime={page.published_at}>{formatDate(page.published_at)}</time>
                {updated && <> · Updated <time dateTime={updated}>{formatDate(updated)}</time></>}
              </li>
            )}
            <li className="flex items-center gap-1.5"><Clock className="size-4" aria-hidden />{minutes} min read</li>
          </ul>
          <div className="mt-8">
            <BookingForm initial={{ tripType: trip?.trip, ...(trip?.to ? { destination: { label: trip.to } } : {}) } as never} airports={airports} booking={booking} />
          </div>
        </div>
      </header>

      {/* Text column capped at 48rem for readable lines; contents and the booking box sit at the right edge. */}
      <div className="container-x mt-8 grid gap-10 lg:grid-cols-[minmax(0,48rem)_16rem] lg:justify-between">
        <div className="min-w-0">
          {page.hero_image_url && (
            <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-[var(--radius-card)] bg-surface">
              <SmartImage src={page.hero_image_url} alt={page.h1} fill priority sizes="(min-width:1024px) 768px, 100vw" className="object-cover" />
            </div>
          )}
          {old
            ? <div className="prose-tib blog-body" dangerouslySetInnerHTML={{ __html: html }} />
            : <PostBlocks blocks={blocks} headings={headings} ctx={ctx} />}
          <PostFaqs faqs={page.faqs} />
          <footer className="mt-12 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/blog" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden /> All guides
            </Link>
            <ShareLinks title={page.h1} url={absoluteUrl(pagePath(page))} />
          </footer>
        </div>
        {/* On phones this box falls below the post, so it only shows there when the post has no booking box of its own. */}
        <aside className={cn("space-y-6 lg:sticky lg:top-24 lg:block lg:self-start", trip && "hidden")}>
          {toc.length >= 2 && <div className="hidden lg:block"><TableOfContents items={toc} /></div>}
          <TripCard trip={trip} />
        </aside>
      </div>

      {/* Older posts kept vehicle cards and the fare table as separate sections. */}
      {legacy && page.sections.filter((s) => s.kind !== "faq").map((s) => <CmsSection key={s.id} section={s} ctx={ctx} />)}

      {related.length > 0 && (
        <section className="container-x pt-14 pb-4" aria-labelledby="more-guides-h">
          <h2 id="more-guides-h" className="mb-5 text-2xl font-bold">More guides</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((p) => <BlogCard key={p.slug} post={p} headingLevel="h3" />)}</div>
        </section>
      )}
      {!preview && (
        <>
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
          <JsonLd data={serviceJsonLd(page, site)} />
          {/* Extra schema written in the post editor sits next to the automatic BlogPosting. */}
          {page.structured_data != null && <JsonLd data={page.structured_data} />}
          {page.faqs.length > 0 && <JsonLd data={faqJsonLd(page.faqs.map((f) => ({ ...f, answer: plainText(f.answer) })))} />}
        </>
      )}
    </article>
  );
}
