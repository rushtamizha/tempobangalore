import { notFound } from "next/navigation";
import type { LinkOption } from "@/components/admin/inline-text-field";
import { SitePageForm, type SitePageDraft } from "@/components/admin/site-page-form";
import { PutBackButton, RemovePageButton } from "@/components/admin/site-page-remove";
import { Panel, RecordHeader } from "@/components/admin/ui";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { ATTACHED_PAGE_TYPES, pagePath } from "@/modules/cms/seo";
import { tokenValues } from "@/modules/content/page-blocks";
import { getFleet, getSettings } from "@/modules/content/queries";
import { defaultContent } from "@/modules/content/site-page-defaults";
import { getDefaultsContext } from "@/modules/content/site-pages-server";
import {
  builtInEntry, BUILT_IN_UPDATED, isSitePageSlug, listSitePages, readSitePages, sitePageText, SITE_PAGES_KEY,
} from "@/modules/content/site-pages";

export const metadata = { title: "Edit page" };

/** A new page starts with a heading and a paragraph to write in. */
const NEW_PAGE: SitePageDraft = {
  menu: "company", name: "", line: "", heading: "", summary: "", seoTitle: "", seoDescription: "",
  eyebrow: "", dated: false, numbered: false, faqHeading: "", band: null,
  facts: [], blocks: [{ type: "heading", level: 2, text: "" }, { type: "paragraph", text: "" }], faqs: [], address: "",
};

/**
 * About Us, a policy or an added page, with everything on it: heading, menu, key facts, content blocks, questions,
 * closing band and the Google text. /admin/pages/new adds a page.
 */
export default async function SitePageEditor({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("content");
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const isNew = slug === "new";
  const builtIn = isSitePageSlug(slug);

  const db = serviceClient();
  const [{ data, error }, { site }, { categories }, published] = await Promise.all([
    db.from("settings").select("value").eq("key", SITE_PAGES_KEY).maybeSingle(),
    getSettings(),
    getFleet(),
    db.from("pages").select("slug, type, title").eq("status", "published").order("type").order("title").then((r) => r.data ?? []),
  ]);
  if (error) throw new Error(`Could not load the page: ${error.message}`);
  const saved = readSitePages(data?.value);
  const entry = isNew ? undefined : saved.pages[slug];
  if (!isNew && !builtIn && !entry) notFound();
  const name = isNew ? "New page" : sitePageText(slug, saved)!.name;
  const back = { href: "/admin/pages", label: "Company & policy pages" };

  if (builtIn && saved.removed.includes(slug)) {
    return (
      <div className="max-w-6xl space-y-4 sm:space-y-6">
        <RecordHeader back={back} title={name} status={{ label: "Removed", tone: "slate" }} subtitle={`/${slug}`} />
        <Panel title="This page is not on the website" description="Put it back to show it again as it was, in its menu, and to change it.">
          <PutBackButton slug={slug} name={name} />
        </Panel>
      </div>
    );
  }

  // A built-in page's own facts, content and questions, written from today's settings, fleet and prices.
  const own = builtIn ? defaultContent(slug, await getDefaultsContext()) : null;
  const original: SitePageDraft | null = builtIn && own ? { ...builtInEntry(slug), ...own, address: slug } : null;
  let initial: SitePageDraft = NEW_PAGE;
  if (entry) {
    initial = {
      menu: entry.menu, name: entry.name, line: entry.line, heading: entry.heading, summary: entry.summary,
      seoTitle: entry.seoTitle, seoDescription: entry.seoDescription, eyebrow: entry.eyebrow, dated: entry.dated,
      numbered: entry.numbered, faqHeading: entry.faqHeading, band: entry.band,
      facts: entry.facts ?? own?.facts ?? [], blocks: entry.blocks ?? own?.blocks ?? [], faqs: entry.faqs ?? own?.faqs ?? [],
      address: slug,
    };
  } else if (original) initial = original;

  // Suggestions for links and buttons: booking, fleet, services, the other company and policy pages, and published pages.
  const links: LinkOption[] = [
    { href: "/book", label: "Booking form" },
    { href: "/fleet", label: "Fleet" },
    ...categories.map((c) => ({ href: `/fleet/${c.slug}`, label: c.name })),
    { href: "/services", label: "Services" },
    { href: "/contact", label: "Contact" },
    ...listSitePages(saved).filter((p) => p.slug !== slug).map((p) => ({ href: `/${p.slug}`, label: p.text.name })),
    { href: "/blog", label: "Blog" },
    ...published.filter((p) => !ATTACHED_PAGE_TYPES.includes(p.type)).map((p) => ({ href: pagePath(p), label: p.title })),
  ].filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i);

  const changedAt = entry?.changedAt ?? (builtIn ? BUILT_IN_UPDATED[slug] : null) ?? entry?.createdAt ?? null;
  const subtitle = isNew
    ? "Write the page in blocks, pick its menu, then add it."
    : `/${slug} · ${entry?.updatedAt ? `Changed ${formatDate(entry.updatedAt)}` : "Not changed yet"}`;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <RecordHeader back={back} title={name} subtitle={subtitle}
        actions={isNew ? undefined : <RemovePageButton page={{ slug, name, builtIn }} />} />
      <SitePageForm
        key={slug}
        slug={isNew ? null : slug}
        builtIn={builtIn}
        initial={initial}
        original={original}
        own={{ facts: Boolean(builtIn && !entry?.facts), blocks: Boolean(builtIn && !entry?.blocks), faqs: Boolean(builtIn && !entry?.faqs) }}
        links={links}
        tokens={tokenValues(site)}
        changedAt={changedAt}
        justCreated={sp.created === "1"}
      />
    </div>
  );
}
