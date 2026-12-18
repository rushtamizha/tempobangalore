import { z } from "zod";
import { BRAND_BYLINE } from "@/lib/brand";
import { isPageLink, PAGE_ICONS, pageBlocksSchema, readPageBlocks, type PageBlock, type PageIcon } from "./page-blocks";
import type { SiteLink } from "./site-links";

/*
 * About Us, the four policies, and the pages added in Admin → Content → Company & policy pages.
 *
 * What the admin saves is in one public settings row (key `site_pages`): `pages` has an entry for each page that was
 * saved or added, and `removed` lists the built-in pages taken off the website. A built-in page with nothing saved
 * shows its original text: SITE_PAGE_DEFAULTS and BUILT_IN_LAYOUT here, and its key facts, content and questions from
 * site-page-defaults.ts. A saved built-in page keeps null for the facts, content or questions it didn't change, so
 * those still follow the settings, the fleet and the prices.
 */

export const SITE_PAGE_SLUGS = ["about", "pricing-policy", "cancellation-policy", "terms", "privacy-policy"] as const;
export type SitePageSlug = (typeof SITE_PAGE_SLUGS)[number];
export const SITE_PAGES_KEY = "site_pages";
export const isSitePageSlug = (s: string): s is SitePageSlug => (SITE_PAGE_SLUGS as readonly string[]).includes(s);

export const PAGE_MENUS = ["company", "policies", "none"] as const;
export type PageMenu = (typeof PAGE_MENUS)[number];
export const PAGE_MENU_LABELS: Record<PageMenu, string> = { company: "Company menu", policies: "Policies menu", none: "Not in a menu" };

export interface SitePageText {
  /** The page's name in the menus, the footer, the breadcrumbs and the cards to the other policies. */
  name: string;
  /** One short line under the name in the menus and on those cards. */
  line: string;
  /** The large heading at the top of the page. */
  heading: string;
  /** The sentence or two under the heading. */
  summary: string;
  /** The title in Google and the browser tab. Saved empty, the heading is used. */
  seoTitle: string;
  /** The text under the title in Google. Saved empty, the summary is used. */
  seoDescription: string;
}

export interface PageFact { icon: PageIcon; value: string; label: string }
export interface PageFaq { question: string; answer: string }
export interface PageBand { heading: string; text: string; label: string; href: string }

/** Where the page is listed, and what sits around its content. */
export interface PageLayout {
  menu: PageMenu;
  /** The small line above the heading, such as "Policies". */
  eyebrow: string;
  /** Shows "Updated" and the date the page last changed in place of the small line. */
  dated: boolean;
  /** Numbers the parts of the page, as on the Terms. */
  numbered: boolean;
  /** The heading over the questions at the end of the page. */
  faqHeading: string;
  /** The dark band at the end, with a button and the phone number. Null for none. */
  band: PageBand | null;
}

export interface PageContent { facts: PageFact[]; blocks: PageBlock[]; faqs: PageFaq[] }

export interface StoredSitePage extends SitePageText, PageLayout {
  /** Null on a built-in page: its own, which follow the settings, the fleet and the prices. */
  facts: PageFact[] | null;
  blocks: PageBlock[] | null;
  faqs: PageFaq[] | null;
  updatedAt: string;
  /** When the words on the page last changed, for "Updated" at the top. Menu and Google text don't count. */
  changedAt: string | null;
  /** When an added page was added, for its place in the menus. */
  createdAt: string | null;
}
export interface SitePagesData { pages: Record<string, StoredSitePage>; removed: SitePageSlug[] }
export const NO_SITE_PAGES: SitePagesData = { pages: {}, removed: [] };

export const SITE_PAGE_DEFAULTS: Record<SitePageSlug, SitePageText> = {
  about: {
    name: "About Us",
    line: "What we rent and where we are",
    heading: "Tempo Travellers, Urbanias and buses with a driver",
    summary: `TTBooking.in ${BRAND_BYLINE} rents group vehicles from Bengaluru for outstation trips, weddings, company travel and airport transfers.`,
    seoTitle: "About Us: Group Vehicle Rental in Bangalore",
    seoDescription: `TTBooking.in ${BRAND_BYLINE} rents Tempo Travellers, Force Urbanias, mini buses and buses with a driver from Bangalore. See what we rent and where to find us.`,
  },
  "pricing-policy": {
    name: "Pricing Policy",
    line: "How your fare is worked out",
    heading: "Pricing Policy",
    summary: "How we work out your fare, what it covers and what you pay on top of it.",
    seoTitle: "Pricing Policy",
    seoDescription: "How TTBooking.in works out the fare for outstation trips, local hire and airport transfers in Bangalore, what it covers and what you pay on top.",
  },
  "cancellation-policy": {
    name: "Cancellation Policy",
    line: "What it costs to cancel",
    heading: "Cancellation Policy",
    summary: "What it costs to cancel, how to tell us, and what to do when your plan changes.",
    seoTitle: "Cancellation Policy",
    seoDescription: "What it costs to cancel a Tempo Traveller, Urbania or bus booking with TTBooking.in, how to cancel, and how to change your trip instead.",
  },
  terms: {
    name: "Terms & Conditions",
    line: "What applies when you book",
    heading: "Terms & Conditions",
    summary: "What applies when you book a vehicle with a driver from TTBooking.in.",
    seoTitle: "Terms & Conditions",
    seoDescription: "Booking, fare, payment and cancellation terms for Tempo Traveller, Force Urbania and bus rentals with a driver from TTBooking.in in Bangalore.",
  },
  "privacy-policy": {
    name: "Privacy Policy",
    line: "What we do with your details",
    heading: "Privacy Policy",
    summary: "What we ask for when you enquire or book, why we need it and who sees it.",
    seoTitle: "Privacy Policy",
    seoDescription: "What TTBooking.in collects when you enquire or book, why we need it, who sees it, and how to have your details corrected or deleted.",
  },
};

const book = (heading: string, text: string): PageBand => ({ heading, text, label: "Start booking", href: "/book" });
const contact = (heading: string, text: string): PageBand => ({ heading, text, label: "Contact us", href: "/contact" });

export const BUILT_IN_LAYOUT: Record<SitePageSlug, PageLayout> = {
  about: { menu: "company", eyebrow: "About us", dated: false, numbered: false, faqHeading: "", band: book("Tell us about your trip", "Send your route and dates, and we check which vehicles are free.") },
  "pricing-policy": { menu: "policies", eyebrow: "Policies", dated: false, numbered: false, faqHeading: "Questions about fares", band: book("See the fare for your trip", "Enter your route and dates, or call us and we work it out with you.") },
  "cancellation-policy": { menu: "policies", eyebrow: "Policies", dated: false, numbered: false, faqHeading: "Questions about cancelling", band: contact("Need to change a booking?", "Have your booking reference ready when you call.") },
  terms: { menu: "policies", eyebrow: "", dated: true, numbered: true, faqHeading: "Questions about booking", band: book("Ready to send a request?", "It is free to send, and our team checks the vehicle for your dates.") },
  "privacy-policy": { menu: "policies", eyebrow: "", dated: true, numbered: false, faqHeading: "Questions about your details", band: contact("Questions about your data?", "Email {email} or call us.") },
};

/**
 * The day the words of a built-in page last changed in the code, for "Updated" at the top until the page is saved in
 * the admin. Change it with the page's text in site-page-defaults.ts.
 */
export const BUILT_IN_UPDATED: Partial<Record<SitePageSlug, string>> = { terms: "2026-12-12", "privacy-policy": "2026-12-18" };

/** A built-in page as it came with the site: its text and layout, and null for its own facts, content and questions. */
export function builtInEntry(slug: SitePageSlug): Omit<StoredSitePage, "updatedAt" | "changedAt" | "createdAt"> {
  return { ...SITE_PAGE_DEFAULTS[slug], ...BUILT_IN_LAYOUT[slug], facts: null, blocks: null, faqs: null };
}

/** The most each field takes. Google shows about 60 characters of a title and 160 of a description. */
export const SITE_PAGE_LIMITS = {
  name: 40, line: 60, heading: 100, summary: 240, seoTitle: 70, seoDescription: 170, eyebrow: 40, faqHeading: 80, address: 60,
} as const;

/** Line breaks and runs of spaces become one space: these fields show on one line or as one paragraph. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const words = (max: number, missing?: string) => {
  const tooLong = `Keep it to ${max} characters or fewer`;
  return z.string().transform(oneLine).pipe(missing ? z.string().min(1, missing).max(max, tooLong) : z.string().max(max, tooLong));
};

const factSchema = z.object({
  icon: z.enum(PAGE_ICONS),
  value: words(40, "Write the fact"),
  label: words(80, "Write a few words under the fact"),
});
const faqSchema = z.object({
  question: words(200, "Write the question"),
  answer: z.string().trim().min(1, "Write the answer").max(2000, "Keep each answer under 2,000 characters"),
});
const bandSchema = z.object({
  heading: words(100, "Write the band's heading"),
  text: words(240),
  label: words(40, "Write the button's text"),
  href: z.string().trim().max(500).refine(isPageLink, "Pick a page on this site or paste a full https:// address"),
});

const pageFields = {
  menu: z.enum(PAGE_MENUS),
  name: words(SITE_PAGE_LIMITS.name, "Write the page's name for the menu"),
  line: words(SITE_PAGE_LIMITS.line),
  heading: words(SITE_PAGE_LIMITS.heading, "Write the heading"),
  summary: words(SITE_PAGE_LIMITS.summary, "Write a sentence for under the heading"),
  seoTitle: words(SITE_PAGE_LIMITS.seoTitle),
  seoDescription: words(SITE_PAGE_LIMITS.seoDescription),
  eyebrow: words(SITE_PAGE_LIMITS.eyebrow),
  dated: z.boolean(),
  numbered: z.boolean(),
  faqHeading: words(SITE_PAGE_LIMITS.faqHeading),
  band: bandSchema.nullable(),
  facts: z.array(factSchema).max(3, "Use up to 3 key facts").nullable(),
  blocks: pageBlocksSchema.nullable(),
  faqs: z.array(faqSchema).max(30, "Use up to 30 questions").nullable(),
};

/** What the editor sends: the page, and for an added page its address. */
export const sitePageSchema = z.object({
  ...pageFields,
  address: z.string().trim().toLowerCase().max(SITE_PAGE_LIMITS.address, `Keep the address to ${SITE_PAGE_LIMITS.address} characters or fewer`).optional(),
}).strict().superRefine((p, ctx) => {
  // The line shows under the name in the menu and on the cards to the other policies.
  if (p.menu !== "none" && !p.line) ctx.addIssue({ code: "custom", path: ["line"], message: "Write a short line for under the name" });
});
export type SitePageInput = z.input<typeof sitePageSchema>;
export type SitePageValues = z.output<typeof sitePageSchema>;

const storedSchema = z.object({
  ...pageFields,
  updatedAt: z.string(),
  changedAt: z.string().nullable().default(null),
  createdAt: z.string().nullable().default(null),
});

/** A page's address: lower-case words joined by single hyphens. */
export const PAGE_ADDRESS = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** The saved pages. An entry that doesn't fit any more is left out; a content block that doesn't is dropped from it. */
export function readSitePages(value: unknown): SitePagesData {
  if (!isObject(value)) return { pages: {}, removed: [] };
  const pages: Record<string, StoredSitePage> = {};
  for (const [slug, entry] of Object.entries(isObject(value.pages) ? value.pages : {})) {
    if (!PAGE_ADDRESS.test(slug) || !isObject(entry)) continue;
    const parsed = storedSchema.safeParse({ ...entry, blocks: Array.isArray(entry.blocks) ? readPageBlocks(entry.blocks) : entry.blocks ?? null });
    if (parsed.success) pages[slug] = parsed.data;
  }
  const removed = Array.isArray(value.removed) ? [...new Set(value.removed.filter((s): s is SitePageSlug => typeof s === "string" && isSitePageSlug(s)))] : [];
  return { pages, removed };
}

/** What the site shows of a page's text: what was saved, or a built-in page's original. Empty Google text follows the heading and summary. */
export function sitePageText(slug: string, data: SitePagesData): SitePageText | null {
  const s = data.pages[slug] ?? (isSitePageSlug(slug) ? SITE_PAGE_DEFAULTS[slug] : null);
  if (!s) return null;
  return {
    name: s.name, line: s.line, heading: s.heading, summary: s.summary,
    seoTitle: s.seoTitle || s.heading, seoDescription: s.seoDescription || s.summary,
  };
}

export interface ListedSitePage { slug: string; builtIn: boolean; menu: PageMenu; text: SitePageText; updatedAt: string | null }

/** The pages on the website: the built-in ones that weren't removed, in their order, then the added ones as they were added. */
export function listSitePages(data: SitePagesData): ListedSitePage[] {
  const builtIn = SITE_PAGE_SLUGS.filter((slug) => !data.removed.includes(slug)).map((slug) => ({
    slug, builtIn: true, menu: data.pages[slug]?.menu ?? BUILT_IN_LAYOUT[slug].menu, updatedAt: data.pages[slug]?.updatedAt ?? null,
  }));
  const added = Object.entries(data.pages)
    .filter(([slug]) => !isSitePageSlug(slug))
    .sort(([, a], [, b]) => (a.createdAt ?? a.updatedAt).localeCompare(b.createdAt ?? b.updatedAt))
    .map(([slug, p]) => ({ slug, builtIn: false, menu: p.menu, updatedAt: p.updatedAt }));
  return [...builtIn, ...added].map((p) => ({ ...p, text: sitePageText(p.slug, data)! }));
}

export const CONTACT_LINK: SiteLink = { href: "/contact", label: "Contact Us", hint: "Call, WhatsApp, email or visit" };
export const BLOG_LINK: SiteLink = { href: "/blog", label: "Blogs", hint: "Routes, fares and trip planning" };

/** The Company and Policies menus: the pages in each, with their saved names. Contact and Blogs have routes of their own. */
export function siteLinks(data: SitePagesData): { company: SiteLink[]; policies: SiteLink[] } {
  const pages = listSitePages(data);
  const links = (menu: PageMenu) => pages.filter((p) => p.menu === menu).map((p) => ({ href: `/${p.slug}`, label: p.text.name, hint: p.text.line }));
  return { company: [...links("company"), CONTACT_LINK, BLOG_LINK], policies: links("policies") };
}

/**
 * The title as browsers and Google get it, for the preview in the admin. Like siteMetadata (src/modules/cms/seo.ts),
 * it adds " | TTBooking.in" unless that makes it longer than 60 characters.
 */
export function shownTitle(title: string): string {
  const branded = `${title} | TTBooking.in`;
  return branded.length > 60 ? title : branded;
}
