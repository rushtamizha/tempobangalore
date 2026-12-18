import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SitePageForm, type SitePageDraft } from "@/components/admin/site-page-form";
import { PageBody } from "@/components/info/page-body";
import { footerColumns } from "@/components/site/footer";
import { revalidateContent } from "@/modules/admin/revalidate";
import { deleteSitePage, restoreSitePage, saveSitePage } from "@/modules/admin/site-page-actions";
import { siteMetadata } from "@/modules/cms/seo";
import { cleanPageBlocks, fillTokens, pageBlocksSchema, type PageBlock, type TokenValues } from "@/modules/content/page-blocks";
import { reservedReason } from "@/modules/content/reserved-paths";
import { defaultContent, type DefaultsContext } from "@/modules/content/site-page-defaults";
import { COMPANY_LINKS, POLICY_LINKS } from "@/modules/content/site-links";
import {
  builtInEntry, listSitePages, readSitePages, shownTitle, siteLinks, SITE_PAGE_SLUGS, sitePageSchema, sitePageText, type SitePageInput,
  type SitePagesData,
} from "@/modules/content/site-pages";

// The pages import the booking form, and the animation library's two packages don't load together outside the site's build.
vi.mock("framer-motion", () => ({ AnimatePresence: () => null, LazyMotion: () => null, m: {}, domAnimation: {}, useReducedMotion: () => true }));

/* ------------------------------------------------------------------ a small stand-in for the database */

type Row = Record<string, unknown>;
const db = {
  settings: null as { value: unknown; updated_at: string } | null,
  pages: [] as string[],
  redirects: [] as { from_path: string; to_path: string }[],
  /** Runs once just before the next settings update, as if someone else saved at that moment. */
  race: null as null | (() => void),
};
let clock = 0;
const stamp = () => `2026-12-18T10:00:${String(clock++).padStart(2, "0")}.000Z`;

function table(name: string) {
  let op: "select" | "update" | "delete" = "select";
  let patch: Row = {};
  const where: [string, unknown][] = [];
  const matches = (r: Row) => where.every(([k, v]) => r[k] === v);
  const run = () => {
    if (name === "settings") {
      if (op === "update") {
        db.race?.();
        db.race = null;
        if (!db.settings || db.settings.updated_at !== where.find(([k]) => k === "updated_at")?.[1]) return { data: [], error: null };
        db.settings = { value: structuredClone(patch.value), updated_at: stamp() };
        return { data: [{ key: "site_pages" }], error: null };
      }
      return { data: db.settings ? structuredClone(db.settings) : null, error: null };
    }
    if (name === "pages") return { data: db.pages.includes(String(where[0]?.[1])) ? { id: "p1" } : null, error: null };
    if (op === "delete") db.redirects = db.redirects.filter((r) => !matches(r));
    else if (op === "update") db.redirects = db.redirects.map((r) => (matches(r) ? { ...r, ...patch } as typeof r : r));
    else return { data: db.redirects.find(matches) ?? null, error: null };
    return { data: null, error: null };
  };
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => { where.push([k, v]); return q; },
    update: (row: Row) => { op = "update"; patch = row; return q; },
    delete: () => { op = "delete"; return q; },
    maybeSingle: async () => run(),
    then: (done: (r: unknown) => unknown) => done(run()),
    insert: async (row: Row) => {
      if (db.settings) return { error: { code: "23505" } };
      db.settings = { value: structuredClone(row.value), updated_at: stamp() };
      return { error: null };
    },
    upsert: async (row: { from_path: string; to_path: string }) => {
      db.redirects = [...db.redirects.filter((r) => r.from_path !== row.from_path), { from_path: row.from_path, to_path: row.to_path }];
      return { error: null };
    },
  };
  return q;
}

vi.mock("@/lib/supabase/admin", () => ({ serviceClient: () => ({ from: table }) }));
vi.mock("@/modules/auth/guard", () => ({ requireAdmin: async () => ({ id: "staff-1", email: "owner@example.com", role: "owner", name: "Owner" }) }));
vi.mock("@/modules/admin/audit", () => ({ audit: async () => undefined }));
vi.mock("@/modules/admin/revalidate", () => ({ revalidateContent: vi.fn() }));
vi.mock("@/modules/admin/media-cleanup", () => ({ deleteUnusedImages: vi.fn(), droppedImages: () => [], imagesIn: () => new Set() }));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, replace() {}, push() {} }) }));

const stored = (): SitePagesData => readSitePages(db.settings?.value);

const ctx: DefaultsContext = {
  rating: { value: 4.9, count: 201 }, seats: [4, 50], categoryCount: 9, rule: { hours: 48, charge: "one day's minimum fare" },
  permits: ["Tamil Nadu"], hasRates: true, spamCheck: true,
};

const newPage: SitePageInput = {
  menu: "policies", name: "Advance refunds", line: "When you get money back", heading: "Advance refunds",
  summary: "When we refund an advance and how long it takes.", seoTitle: "", seoDescription: "", eyebrow: "Policies",
  dated: false, numbered: false, faqHeading: "", band: null, facts: [],
  blocks: [{ type: "heading", level: 2, text: "Advance refunds" }, { type: "paragraph", text: "Call {phone} to ask about a refund." }],
  faqs: [], address: "advance-refunds",
};
/** A built-in page as it came with the site, sent the way the editor sends it when only `patch` changed. */
const builtIn = (slug: (typeof SITE_PAGE_SLUGS)[number], patch: Partial<SitePageInput> = {}): SitePageInput => ({ ...builtInEntry(slug), ...patch });

/* ------------------------------------------------------------------ the pages that come with the site */

describe("the pages that come with the site", () => {
  it("keep their words within the limits, with titles Google shows in full", () => {
    for (const slug of SITE_PAGE_SLUGS) {
      const page = { ...builtInEntry(slug), ...defaultContent(slug, ctx) };
      const r = sitePageSchema.safeParse(page);
      expect(r.success, `${slug}: ${r.success ? "" : JSON.stringify(r.error.issues[0])}`).toBe(true);
      expect(page.facts.length, slug).toBeLessThanOrEqual(3);
      expect(shownTitle(page.seoTitle).length, slug).toBeLessThanOrEqual(60);
      expect(page.seoDescription.length, slug).toBeLessThanOrEqual(160);
    }
  });

  it("start the menus with the same names as before", () => {
    expect(POLICY_LINKS.map((l) => l.label)).toEqual(["Pricing Policy", "Cancellation Policy", "Terms & Conditions", "Privacy Policy"]);
    expect(POLICY_LINKS.map((l) => l.hint)).toEqual(["How your fare is worked out", "What it costs to cancel", "What applies when you book", "What we do with your details"]);
    expect(COMPANY_LINKS.map((l) => l.label)).toEqual(["About Us", "Contact Us", "Blogs"]);
  });

  it("write their facts from today's settings, and leave out what isn't there", () => {
    const about = defaultContent("about", ctx);
    expect(about.facts.map((f) => f.value)).toContain("4.9 out of 5");
    const noRating = defaultContent("about", { ...ctx, rating: null });
    expect(noRating.facts.map((f) => f.value)).not.toContain("4.9 out of 5");
    const pricing = (hasRates: boolean) => defaultContent("pricing-policy", { ...ctx, hasRates }).blocks.some((b) => b.type === "live" && b.part === "rates");
    expect(pricing(true)).toBe(true);
    expect(pricing(false)).toBe(false);
    const privacy = (spamCheck: boolean) => JSON.stringify(defaultContent("privacy-policy", { ...ctx, spamCheck }).blocks).includes("Cloudflare");
    expect(privacy(true)).toBe(true);
    expect(privacy(false)).toBe(false);
  });

  it("previews the Google title the way the site writes it", () => {
    for (const title of ["Pricing Policy", "About Us: Group Vehicle Rental in Bangalore", "A heading long enough that the site name no longer fits"]) {
      expect(shownTitle(title)).toBe(siteMetadata({ title, description: "x", path: "/x" }).openGraph?.title);
    }
  });
});

/* ------------------------------------------------------------------ reading what was saved */

describe("saved pages", () => {
  it("keep what fits, drop a broken entry or block, and only remove pages that came with the site", () => {
    const data = readSitePages({
      pages: {
        terms: { ...builtInEntry("terms"), heading: "Booking terms", updatedAt: "2026-12-18T10:00:00.000Z" },
        "advance-refunds": { ...newPage, address: undefined, blocks: [{ type: "paragraph", text: "Fine" }, { type: "vehicles" }], updatedAt: "x", createdAt: "x" },
        "Bad Address": { ...newPage, updatedAt: "x" },
        junk: { name: "x" },
      },
      removed: ["privacy-policy", "advance-refunds", "nope", "privacy-policy"],
    });
    expect(Object.keys(data.pages).sort()).toEqual(["advance-refunds", "terms"]);
    expect(data.pages["advance-refunds"]!.blocks).toEqual([{ type: "paragraph", text: "Fine" }]);
    expect(data.removed).toEqual(["privacy-policy"]);
    expect(sitePageText("terms", data)!.heading).toBe("Booking terms");
    expect(readSitePages(null)).toEqual({ pages: {}, removed: [] });
    expect(readSitePages(["terms"])).toEqual({ pages: {}, removed: [] });
  });

  it("give Google the heading and summary when its title and description are left empty", () => {
    const data = readSitePages({ pages: { terms: { ...builtInEntry("terms"), seoTitle: "", seoDescription: "", updatedAt: "x" } } });
    const text = sitePageText("terms", data)!;
    expect(text.seoTitle).toBe(text.heading);
    expect(text.seoDescription).toBe(text.summary);
    expect(sitePageText("unknown", data)).toBeNull();
  });

  it("list added pages in their menu after the built-in ones, and drop removed pages from the menus and the footer", () => {
    const data = readSitePages({
      pages: {
        "group-discounts": { ...newPage, menu: "company", name: "Group discounts", line: "For 3 vehicles or more", updatedAt: "b", createdAt: "2026-12-18T09:00:00Z" },
        "advance-refunds": { ...newPage, updatedAt: "a", createdAt: "2026-12-18T08:00:00Z" },
        "office-rules": { ...newPage, menu: "none", name: "Office rules", updatedAt: "c", createdAt: "2026-12-18T07:00:00Z" },
        about: { ...builtInEntry("about"), name: "Who we are", updatedAt: "d" },
      },
      removed: ["privacy-policy"],
    });
    expect(listSitePages(data).map((p) => p.slug)).toEqual([
      "about", "pricing-policy", "cancellation-policy", "terms", "office-rules", "advance-refunds", "group-discounts",
    ]);
    const links = siteLinks(data);
    expect(links.company.map((l) => l.label)).toEqual(["Who we are", "Group discounts", "Contact Us", "Blogs"]);
    expect(links.policies.map((l) => l.href)).toEqual(["/pricing-policy", "/cancellation-policy", "/terms", "/advance-refunds"]);
    const columns = footerColumns([], [], [], links);
    expect(columns.find((c) => c.title === "Policies")!.links.map((l) => l.label)).toContain("Advance refunds");
    expect(columns.find((c) => c.title === "Policies")!.links.map((l) => l.label)).not.toContain("Privacy Policy");
  });

  it("leave the Policies column out of the footer when every policy is removed", () => {
    const links = siteLinks(readSitePages({ removed: ["pricing-policy", "cancellation-policy", "terms", "privacy-policy"] }));
    expect(links.policies).toEqual([]);
    expect(footerColumns([], [], [], links).map((c) => c.title)).not.toContain("Policies");
  });
});

/* ------------------------------------------------------------------ what the editor sends */

describe("the page editor's fields", () => {
  it("keep each short field on one line, and ask for the line under the name only for pages in a menu", () => {
    const tidy = sitePageSchema.safeParse({ ...newPage, name: "  Advance \n refunds ", summary: "One.\n\nTwo." });
    expect(tidy.success && tidy.data.name).toBe("Advance refunds");
    expect(tidy.success && tidy.data.summary).toBe("One. Two.");
    const noLine = (menu: SitePageInput["menu"]) => sitePageSchema.safeParse({ ...newPage, menu, line: "" });
    expect(noLine("policies").success).toBe(false);
    expect(noLine("none").success).toBe(true);
    const empty = sitePageSchema.safeParse({ ...newPage, heading: "   ", name: "" });
    expect(empty.success ? [] : empty.error.issues.map((i) => i.path.join("."))).toEqual(expect.arrayContaining(["heading", "name"]));
    expect(sitePageSchema.safeParse({ ...newPage, extra: "no" }).success).toBe(false);
    expect(sitePageSchema.safeParse({ ...newPage, facts: Array(4).fill({ icon: "clock", value: "3 hours", label: "Notice" }) }).success).toBe(false);
  });

  it("only let the closing band's button open a page on the site or a full address", () => {
    const band = (href: string) => sitePageSchema.safeParse({ ...newPage, band: { heading: "Questions?", text: "", label: "Contact us", href } }).success;
    expect(band("/contact")).toBe(true);
    expect(band("https://wa.me/919900610570")).toBe(true);
    expect(band("javascript:alert(1)")).toBe(false);
    expect(band("contact")).toBe(false);
  });

  it("keep blocks that only belong in blog posts out of a page", () => {
    expect(pageBlocksSchema.safeParse([{ type: "vehicles", show: "models", categories: [], models: [], fares: true }]).success).toBe(false);
    expect(pageBlocksSchema.safeParse([{ type: "steps", items: [{ title: "Call us", text: "Any time." }] }]).success).toBe(true);
  });

  it("drop the empty blocks, steps and points the editor leaves behind", () => {
    const blocks: PageBlock[] = [
      { type: "heading", level: 2, text: "" },
      { type: "steps", items: [{ title: "", text: "" }, { title: "Call us", text: "" }] },
      { type: "points", eyebrow: "", title: "", text: "", items: [{ icon: "clock", title: "", text: "" }] },
      { type: "live", part: "rates", eyebrow: "x", title: "Rates", text: "y" },
    ];
    expect(cleanPageBlocks(blocks)).toEqual([
      { type: "steps", items: [{ title: "Call us", text: "" }] },
      { type: "live", part: "rates", eyebrow: "", title: "", text: "" },
    ]);
  });

  it("refuse addresses the site's own pages and redirects use", () => {
    expect(reservedReason("contact")).toMatch(/Another part of the website/);
    expect(reservedReason("terms")).toMatch(/Another part of the website/);
    expect(reservedReason("refund-policy")).toBe("This address opens the Cancellation Policy page. Use another address.");
    expect(reservedReason("group-discounts")).toBeNull();
  });
});

/* ------------------------------------------------------------------ {phone} and the other values from Settings */

describe("values from Settings in the text", () => {
  const v: TokenValues = { phone: "+91 96069 19481", whatsapp: "+91 99006 10570", email: "hello@example.in", hours: "24/7 Service", "cancellation terms": "Free up to 48 hours before pickup." };

  it("fill in as links where they can be pressed, and as plain words elsewhere", () => {
    expect(fillTokens("Call {phone} or email {EMAIL}.", v)).toBe("Call [+91 96069 19481](tel:+919606919481) or email [hello@example.in](mailto:hello@example.in).");
    expect(fillTokens("[Send a WhatsApp message]({whatsapp}) any time, {hours}.", v)).toBe("[Send a WhatsApp message](https://wa.me/919900610570) any time, 24/7 Service.");
    expect(fillTokens("**Call** {phone}, see [the fleet](/fleet).", v, { links: false })).toBe("Call +91 96069 19481, see the fleet.");
    expect(fillTokens("{cancellation terms}", v)).toBe(v["cancellation terms"]);
    expect(fillTokens("Keep {unknown} as it is.", v)).toBe("Keep {unknown} as it is.");
  });

  it("leave a link to a removed page as plain words", () => {
    expect(fillTokens("Read the [privacy policy](/privacy-policy) and the [terms](/terms#fares).", v, { dead: ["/privacy-policy", "/terms"] }))
      .toBe("Read the privacy policy and the terms.");
  });

  it("leave nothing behind when a value is missing in Settings", () => {
    expect(fillTokens("Call {phone}.", { ...v, phone: "" })).toBe("Call .");
  });
});

/* ------------------------------------------------------------------ how a page draws its blocks */

describe("a page drawn from its blocks", () => {
  const values: TokenValues = { phone: "+91 96069 19481", whatsapp: "", email: "", hours: "", "cancellation terms": "" };
  const draw = (blocks: PageBlock[], numbered = false) => renderToStaticMarkup(h(PageBody, {
    blocks, numbered, fill: (s: string) => fillTokens(s, values), plain: (s: string) => fillTokens(s, values, { links: false }),
  }));

  it("numbers the headings when asked and lists them beside the page", () => {
    const html = draw([
      { type: "heading", level: 2, text: "Sending a request" }, { type: "paragraph", text: "Call {phone}." },
      { type: "heading", level: 2, text: "Payment" }, { type: "list", ordered: false, items: ["Advance", "Balance"] },
    ], true);
    expect(html).toContain("1. Sending a request");
    expect(html).toContain("2. Payment");
    expect(html).toContain('href="#sending-a-request"');
    expect(html).toContain('href="tel:+919606919481"');
  });

  it("shows text without a heading as one part with no list beside it", () => {
    const html = draw([{ type: "paragraph", text: "Only a few words." }]);
    expect(html).toContain("Only a few words.");
    expect(html).not.toContain("On this page");
  });
});

/* ------------------------------------------------------------------ saving, removing and putting back */

describe("adding, changing and removing pages in the admin", () => {
  beforeEach(() => {
    db.settings = null;
    db.pages = ["nandi-hills-trip"];
    db.redirects = [];
    db.race = null;
    vi.mocked(revalidateContent).mockClear();
  });

  it("adds a page at its address and lists it in its menu", async () => {
    const r = await saveSitePage(null, newPage);
    expect(r).toEqual({ ok: true, id: "advance-refunds" });
    const page = stored().pages["advance-refunds"]!;
    expect(page.heading).toBe("Advance refunds");
    expect(page.createdAt).toBeTruthy();
    expect(page.changedAt).toBeTruthy();
    expect(siteLinks(stored()).policies.at(-1)).toEqual({ href: "/advance-refunds", label: "Advance refunds", hint: "When you get money back" });
    expect(revalidateContent).toHaveBeenCalledWith(["settings"], ["/advance-refunds", "/sitemap.xml"]);
  });

  it("refuses an address the site, a blog post, a redirect or another page already uses", async () => {
    const tryAddress = async (address: string) => {
      const r = await saveSitePage(null, { ...newPage, address });
      return r.ok ? "" : r.fieldErrors?.address;
    };
    expect(await tryAddress("contact")).toMatch(/Another part of the website/);
    expect(await tryAddress("about-us")).toMatch(/opens the About Us page/);
    expect(await tryAddress("nandi-hills-trip")).toMatch(/blog post/);
    expect(await tryAddress("new")).toMatch(/admin uses this address/);
    expect(await tryAddress("Advance Refunds")).toMatch(/lower-case letters/);
    db.redirects = [{ from_path: "/old-offer", to_path: "/fleet" }];
    expect(await tryAddress("old-offer")).toMatch(/already opens another page/);
    await saveSitePage(null, newPage);
    expect(await tryAddress("advance-refunds")).toMatch(/Another page uses this address/);
    expect(Object.keys(stored().pages)).toEqual(["advance-refunds"]);
  });

  it("moves an added page to a new address and sends the old address on", async () => {
    await saveSitePage(null, newPage);
    const createdAt = stored().pages["advance-refunds"]!.createdAt;
    const r = await saveSitePage("advance-refunds", { ...newPage, address: "refunds" });
    expect(r).toEqual({ ok: true, id: "refunds" });
    expect(Object.keys(stored().pages)).toEqual(["refunds"]);
    expect(stored().pages.refunds!.createdAt).toBe(createdAt);
    expect(db.redirects).toEqual([{ from_path: "/advance-refunds", to_path: "/refunds" }]);
    // Moving it back takes the redirect back too.
    await saveSitePage("refunds", { ...newPage, address: "advance-refunds" });
    expect(db.redirects).toEqual([{ from_path: "/refunds", to_path: "/advance-refunds" }]);
  });

  it("saves a built-in page's changes and leaves its own content following the settings", async () => {
    const r = await saveSitePage("terms", builtIn("terms", { heading: "Booking terms", address: "somewhere-else" }));
    expect(r).toEqual({ ok: true, id: "terms" });
    const page = stored().pages.terms!;
    expect(page.heading).toBe("Booking terms");
    expect(page.blocks).toBeNull();
    expect(page.facts).toBeNull();
    expect(page.changedAt).toBeTruthy();
    expect(Object.keys(stored().pages)).toEqual(["terms"]);
  });

  it("keeps the Updated date when only the menu or the Google text changes", async () => {
    await saveSitePage("privacy-policy", builtIn("privacy-policy", { seoTitle: "Privacy", name: "Your details" }));
    expect(stored().pages["privacy-policy"]!.changedAt).toBeNull();
    await saveSitePage("privacy-policy", builtIn("privacy-policy", { seoTitle: "Privacy", name: "Your details", summary: "What we keep." }));
    const changed = stored().pages["privacy-policy"]!.changedAt;
    expect(changed).toBeTruthy();
    await saveSitePage("privacy-policy", builtIn("privacy-policy", { seoTitle: "Privacy policy", name: "Your details", summary: "What we keep." }));
    expect(stored().pages["privacy-policy"]!.changedAt).toBe(changed);
  });

  it("names the block to fix and saves nothing", async () => {
    const blocks: PageBlock[] = [{ type: "paragraph", text: "Fine" }, { type: "button", label: "Open", href: "javascript:alert(1)" }];
    const r = await saveSitePage(null, { ...newPage, blocks });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.block).toBe(1);
    expect(!r.ok && r.fieldErrors?.blocks).toMatch(/^Block 2: /);
    expect(db.settings).toBeNull();
  });

  it("removes a built-in page with its text kept, and puts it back as it was", async () => {
    await saveSitePage("about", builtIn("about", { heading: "Group vehicles with a driver" }));
    expect(await deleteSitePage("about")).toEqual({ ok: true });
    expect(stored().removed).toEqual(["about"]);
    expect(listSitePages(stored()).map((p) => p.slug)).not.toContain("about");
    expect(siteLinks(stored()).company.map((l) => l.href)).toEqual(["/contact", "/blog"]);
    const blocked = await saveSitePage("about", builtIn("about"));
    expect(blocked.ok).toBe(false);
    expect(await restoreSitePage("about")).toEqual({ ok: true });
    expect(stored().removed).toEqual([]);
    expect(sitePageText("about", stored())!.heading).toBe("Group vehicles with a driver");
  });

  it("deletes an added page for good, with the addresses that led to it", async () => {
    await saveSitePage(null, newPage);
    await saveSitePage("advance-refunds", { ...newPage, address: "refunds" });
    db.redirects.push({ from_path: "/other", to_path: "/fleet" });
    expect(await deleteSitePage("refunds")).toEqual({ ok: true });
    expect(stored().pages).toEqual({});
    expect(stored().removed).toEqual([]);
    expect(db.redirects).toEqual([{ from_path: "/other", to_path: "/fleet" }]);
    expect((await deleteSitePage("refunds")).ok).toBe(false);
    expect((await restoreSitePage("refunds")).ok).toBe(false);
  });

  it("keeps both changes when two people save different pages at the same moment", async () => {
    await saveSitePage(null, newPage);
    db.race = () => {
      const value = structuredClone(db.settings!.value) as { pages: Record<string, unknown> };
      value.pages["group-discounts"] = { ...newPage, address: undefined, menu: "company", updatedAt: "x", createdAt: "x" };
      db.settings = { value, updated_at: "someone-else" };
    };
    const r = await saveSitePage("terms", builtIn("terms", { heading: "Booking terms" }));
    expect(r.ok).toBe(true);
    expect(Object.keys(stored().pages).sort()).toEqual(["advance-refunds", "group-discounts", "terms"]);
  });
});

/* ------------------------------------------------------------------ the editor in the admin */

describe("the page editor", () => {
  const tokens: TokenValues = { phone: "+91 96069 19481", whatsapp: "+91 99006 10570", email: "hello@example.in", hours: "24/7 Service", "cancellation terms": "" };
  const open = (slug: string | null, draft: SitePageDraft, original: SitePageDraft | null) => renderToStaticMarkup(h(SitePageForm, {
    slug, builtIn: original !== null, initial: draft, original, own: { facts: true, blocks: true, faqs: true }, links: [{ href: "/fleet", label: "Fleet" }],
    tokens, changedAt: "2026-12-12", justCreated: false,
  }));

  it("opens a built-in page with its text, content, questions and closing band", () => {
    const original: SitePageDraft = { ...builtInEntry("cancellation-policy"), ...defaultContent("cancellation-policy", ctx), address: "cancellation-policy" };
    const html = open("cancellation-policy", original, original);
    expect(html).toContain('value="Cancellation Policy"');
    expect(html).toContain("ttbooking.in/cancellation-policy");
    expect(html).toContain('value="Questions about cancelling"');
    expect(html).toContain('value="Need to change a booking?"');
    expect(html).toContain("Restore original text");
    expect(html).toContain("came with the site and follow your settings");
    expect(html).toContain("{phone}");
    // The words on screen, with no H1/H2/H3, HTML or JSON for the owner to deal with.
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b(H[1-6]|HTML|JSON)\b/);
  });

  it("opens an empty page to add, with its address to fill in", () => {
    const blank: SitePageDraft = {
      ...newPage, address: "", name: "", line: "", heading: "", summary: "", facts: [], faqs: [],
      blocks: [{ type: "heading", level: 2, text: "" }, { type: "paragraph", text: "" }],
    } as SitePageDraft;
    const html = open(null, blank, null);
    expect(html).toContain('id="page-address"');
    expect(html).toContain("Add page");
    expect(html).not.toContain("Restore original text");
    expect(html).not.toContain("View page");
  });
});
