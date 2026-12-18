import "server-only";
import { unstable_cache } from "next/cache";
import { publicClient } from "@/lib/supabase/public";
import { formatDate, istDate } from "@/lib/utils";
import { permitStates, startingPrice } from "@/modules/fares/engine";
import { cancellationRule, seatSpan } from "./policy";
import { getFleet, getPricing, getSettings, TAGS } from "./queries";
import { defaultContent, type DefaultsContext } from "./site-page-defaults";
import {
  BUILT_IN_LAYOUT, BUILT_IN_UPDATED, isSitePageSlug, listSitePages, NO_SITE_PAGES, readSitePages, siteLinks, sitePageText, SITE_PAGES_KEY,
  type PageContent, type PageLayout, type SitePagesData, type SitePageSlug, type SitePageText,
} from "./site-pages";

/**
 * What the admin saved for the company and policy pages. Cached with the settings, so saving a page in the admin
 * (which clears the settings tag) shows it at once, in the menus too.
 */
export const getSitePagesData = unstable_cache(async (): Promise<SitePagesData> => {
  const db = publicClient();
  if (!db) return NO_SITE_PAGES;
  const { data, error } = await db.from("settings").select("value").eq("key", SITE_PAGES_KEY).maybeSingle();
  if (error) throw new Error(`Failed to load the company and policy pages: ${error.message}`);
  return readSitePages(data?.value);
}, ["site-pages"], { tags: [TAGS.settings], revalidate: 3600 });

/** The Company and Policies menus, with the pages and names saved in the admin. */
export async function getSiteLinks() {
  return siteLinks(await getSitePagesData());
}

/**
 * The text of a built-in page. Only the page files from before the editor use it (about.tsx and the four policies in
 * src/components/info), which nothing draws any more.
 */
export async function getSitePage(slug: SitePageSlug): Promise<SitePageText> {
  return sitePageText(slug, await getSitePagesData())!;
}

/** The company and policy pages on the website, in menu order. */
export async function getListedSitePages() {
  return listSitePages(await getSitePagesData());
}

/** Today's settings, fleet and prices, which the built-in pages' own facts and text are written from. */
export async function getDefaultsContext(): Promise<DefaultsContext> {
  const [{ site }, { categories, models }, pricing] = await Promise.all([getSettings(), getFleet(), getPricing()]);
  const today = istDate(new Date());
  return {
    rating: site.googleRating ? { value: site.googleRating.value, count: site.googleRating.count } : null,
    seats: seatSpan(categories, models),
    categoryCount: categories.length,
    rule: cancellationRule(site.cancellationTerms),
    permits: permitStates(pricing.permits),
    hasRates: models.some((m) => {
      if (m.availability === "hidden") return false;
      const s = startingPrice(m.id, pricing, today);
      return Boolean(s.perKm || s.localFrom);
    }),
    spamCheck: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
  };
}

export interface SitePageView {
  slug: string;
  builtIn: boolean;
  text: SitePageText;
  /** The small line above the heading as the page shows it: the saved one, or "Updated" with the date. */
  eyebrow: string;
  layout: PageLayout;
  content: PageContent;
  /** Built-in pages taken off the website. Links to them show as plain words. */
  dead: string[];
}

/** Everything a company or policy page shows, or null when no such page is on the website. */
export async function getSitePageView(slug: string): Promise<SitePageView | null> {
  const data = await getSitePagesData();
  const builtIn = isSitePageSlug(slug);
  const saved = data.pages[slug];
  if (builtIn ? data.removed.includes(slug) : !saved) return null;
  const base = saved ?? BUILT_IN_LAYOUT[slug as keyof typeof BUILT_IN_LAYOUT];
  const layout: PageLayout = { menu: base.menu, eyebrow: base.eyebrow, dated: base.dated, numbered: base.numbered, faqHeading: base.faqHeading, band: base.band };
  // A built-in page's own facts, content and questions, for the ones it hasn't changed.
  const own = builtIn && (!saved || !saved.facts || !saved.blocks || !saved.faqs) ? defaultContent(slug, await getDefaultsContext()) : null;
  const content: PageContent = {
    facts: saved?.facts ?? own?.facts ?? [],
    blocks: saved?.blocks ?? own?.blocks ?? [],
    faqs: saved?.faqs ?? own?.faqs ?? [],
  };
  const changed = saved?.changedAt ?? (builtIn ? BUILT_IN_UPDATED[slug] : null) ?? saved?.createdAt ?? null;
  return {
    slug, builtIn, layout, content,
    text: sitePageText(slug, data)!,
    eyebrow: layout.dated && changed ? `Updated ${formatDate(changed)}` : layout.eyebrow,
    dead: data.removed.map((s) => `/${s}`),
  };
}
