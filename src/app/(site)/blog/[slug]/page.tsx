import { previewToken } from "@/modules/cms/preview";
import { Keywords } from "@/components/ui/keywords";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/cms/page-view";
import { CmsSection } from "@/components/cms/sections";
import { FaqList } from "@/components/home/simple-sections";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { formatDate, slugify } from "@/lib/utils";
import { enhanceTables, optimizeImages } from "@/modules/cms/blog-html";
import { breadcrumbJsonLd, faqJsonLd, JsonLd, pageMetadata, serviceJsonLd } from "@/modules/cms/seo";
import { getAirports, getAllPublishedPaths, getFleet, getPageLinks, getPreviewPage, getPricing, getPublishedPage, getRedirect, getSettings } from "@/modules/content/queries";
import { BlogCard } from "@/components/blog/blog-card";

export const revalidate = 3600;
type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getAllPublishedPaths()).filter((p) => p.type === "blog").map((p) => ({ slug: p.slug }));
}

async function load(slug: string) {
  const token = await previewToken();
  if (token) {
    const p = await getPreviewPage(slug, token);
    if (p?.type === "blog") return { page: p, preview: true };
  }
  const p = await getPublishedPage(slug);
  return p?.type === "blog" ? { page: p, preview: false } : null;
}

/** Add ids to h2/h3 and collect a table of contents. */
function withToc(html: string) {
  const toc: { id: string; text: string; level: number }[] = [];
  const out = html.replace(/<h([23])>(.*?)<\/h\1>/g, (_, l: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "");
    const id = slugify(text).slice(0, 60);
    toc.push({ id, text, level: Number(l) });
    return `<h${l} id="${id}">${inner}</h${l}>`;
  });
  return { html: out, toc };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug);
  return r ? pageMetadata(r.page, { preview: r.preview }) : {};
}

export default async function BlogPost({ params }: Props) {
  const { slug } = await params;
  const r = await load(slug);
  if (!r) {
    // A renamed post leaves a redirect from its old URL.
    const rd = await getRedirect(`/blog/${slug}`);
    if (rd) (rd.permanent ? permanentRedirect : redirect)(rd.to_path);
    notFound();
  }
  const { page } = r;
  const [{ site, booking }, airports, fleet, pricing, posts] = await Promise.all([getSettings(), getAirports(), getFleet(), getPricing(), getPageLinks(["blog"])]);
  const toced = withToc(sanitizeRichText(page.body ?? ""));
  const { toc } = toced;
  const html = optimizeImages(enhanceTables(toced.html));
  const words = `${page.intro ?? ""} ${html.replace(/<[^>]+>/g, " ")}`.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  // Show "Updated" only when the post changed at least a day after publishing.
  const updated = page.published_at && Date.parse(page.updated_at) - Date.parse(page.published_at) > 86_400_000 ? page.updated_at : null;
  const related = posts.filter((p) => p.slug !== page.slug).slice(0, 3);
  const crumbs = [{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: page.title, path: `/blog/${page.slug}` }];

  return (
    <article className="pb-10">
      {r.preview && <div className="bg-amber-100 py-2 text-center text-sm font-semibold text-amber-900">Preview only, not published</div>}
      <header className="page-hero">
        {/* Full container width: header, text and content blocks all start at the same edge as the site logo. */}
        <div className="container-x pt-10 pb-12 sm:pt-14">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-3xl text-3xl leading-tight font-extrabold sm:text-5xl"><Keywords text={page.h1} /></h1>
          <p className="mt-4 text-sm text-muted">
            {page.author_name ?? site.name}
            {page.published_at && <> · <time dateTime={page.published_at}>{formatDate(page.published_at)}</time></>}
            {updated && <> · Updated <time dateTime={updated}>{formatDate(updated)}</time></>}
            {` · ${minutes} min read`}
          </p>
        </div>
      </header>
      {/* Text column capped at 48rem for readable lines; the table of contents sits at the right edge. */}
      <div className="container-x mt-8 grid gap-10 lg:grid-cols-[minmax(0,48rem)_15rem] lg:justify-between">
        <div className="min-w-0">
          {page.hero_image_url && (
            <div className="relative mb-8 aspect-[2/1] overflow-hidden rounded-[var(--radius-card)]">
              <SmartImage src={page.hero_image_url} alt={page.h1} fill priority sizes="(min-width:1024px) 768px, 100vw" className="object-cover" />
            </div>
          )}
          {page.intro && <p className="mb-6 text-xl text-ink/80">{page.intro}</p>}
          <div className="prose-tib blog-body" dangerouslySetInnerHTML={{ __html: html }} />
          <div className="mt-10 rounded-3xl bg-brand-50 p-6">
            <p className="font-display text-xl font-bold">Planning a group trip?</p>
            <p className="mt-1 text-muted">Compare Tempo Travellers and Urbanias with transparent fares.</p>
            <Button asChild className="mt-4"><Link href="/book">Check fares</Link></Button>
          </div>
        </div>
        {toc.length >= 3 && (
          <aside className="hidden lg:block">
            <nav aria-label="Table of contents" className="sticky top-24 text-sm">
              <p className="mb-3 font-semibold">On this page</p>
              <ul className="space-y-2 border-l border-line">
                {toc.map((t) => <li key={t.id} className={t.level === 3 ? "pl-6" : "pl-3"}><a href={`#${t.id}`} className="text-muted hover:text-brand-600">{t.text}</a></li>)}
              </ul>
            </nav>
          </aside>
        )}
      </div>
      {page.sections.map((s) => <CmsSection key={s.id} section={s} ctx={{ page, models: fleet.models, categories: fleet.categories, pricing, airports, booking }} />)}
      {/* A post can place its FAQs mid-page with an "faq" block; otherwise they go here. */}
      {!page.sections.some((s) => s.kind === "faq") && <FaqList faqs={page.faqs} />}
      {related.length > 0 && (
        <section className="container-x py-10" aria-labelledby="more-guides-h">
          <h2 id="more-guides-h" className="mb-5 text-2xl font-bold">More guides</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((p) => <BlogCard key={p.slug} post={p} headingLevel="h3" />)}</div>
        </section>
      )}
      {!r.preview && (
        <>
          <JsonLd data={breadcrumbJsonLd(crumbs)} />
          <JsonLd data={serviceJsonLd(page, site)} />
          {/* Extra schema written in the post editor sits next to the automatic BlogPosting. */}
          {page.structured_data != null && <JsonLd data={page.structured_data} />}
          {page.faqs.length > 0 && <JsonLd data={faqJsonLd(page.faqs)} />}
        </>
      )}
    </article>
  );
}
