"use server";

import { after } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { cleanPageBlocks } from "@/modules/content/page-blocks";
import { TAGS } from "@/modules/content/queries";
import { reservedReason } from "@/modules/content/reserved-paths";
import {
  builtInEntry, isSitePageSlug, PAGE_ADDRESS, readSitePages, sitePageSchema, SITE_PAGES_KEY, type SitePagesData, type StoredSitePage,
} from "@/modules/content/site-pages";
import type { AdminResult } from "./actions";
import { audit } from "./audit";
import { deleteUnusedImages, droppedImages, imagesIn } from "./media-cleanup";
import { revalidateContent } from "./revalidate";

/*
 * Admin → Content → Company & policy pages: save a page, add one, delete one, and put back a page that came with the
 * site. Every page is in the one public `site_pages` settings row (src/modules/content/site-pages.ts).
 */

type Db = ReturnType<typeof serviceClient>;
/** Like AdminResult, with the number of the content block that needs fixing, so the editor can scroll to it. */
export type SitePageResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string>; block?: number };
type Changed = { ok: true; before: SitePagesData; after: SitePagesData } | { ok: false; error: string };

const FAILED = "Could not save the page. Try again.";
const ADDRESS_TAKEN = "Another page uses this address. Add a word or two.";

/**
 * Reads the pages, makes one change and writes them back. When someone else saved in between, it reads them again
 * and makes the change on top of theirs, so two people saving different pages don't undo each other.
 */
async function changePages(db: Db, change: (data: SitePagesData) => SitePagesData | string): Promise<Changed> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: row, error } = await db.from("settings").select("value, updated_at").eq("key", SITE_PAGES_KEY).maybeSingle();
    if (error) return { ok: false, error: FAILED };
    const before = readSitePages(row?.value);
    const next = change(structuredClone(before));
    if (typeof next === "string") return { ok: false, error: next };
    const value = { pages: next.pages, removed: next.removed };
    const now = new Date().toISOString();
    if (!row) {
      const { error: insertError } = await db.from("settings").insert({ key: SITE_PAGES_KEY, value, is_public: true, updated_at: now });
      if (!insertError) return { ok: true, before, after: next };
      if (insertError.code !== "23505") return { ok: false, error: FAILED };
      continue;
    }
    const { data: written, error: updateError } = await db.from("settings")
      .update({ value, is_public: true, updated_at: now })
      .eq("key", SITE_PAGES_KEY).eq("updated_at", row.updated_at)
      .select("key");
    if (updateError) return { ok: false, error: FAILED };
    if (written.length) return { ok: true, before, after: next };
  }
  return { ok: false, error: "Someone else saved a page at the same moment. Save again." };
}

/** The words people read on the page, so "Updated" at the top only moves when they change. */
const visible = (p: Pick<StoredSitePage, "heading" | "summary" | "eyebrow" | "numbered" | "facts" | "blocks" | "faqHeading" | "faqs" | "band">) =>
  JSON.stringify([p.heading, p.summary, p.eyebrow, p.numbered, p.facts, p.blocks, p.faqHeading, p.faqs, p.band]);

const invalid = (fieldErrors: Record<string, string>, block?: number): SitePageResult => ({ ok: false, error: "Please fix the highlighted fields", fieldErrors, block });

/**
 * Saves a page, or adds one when `slug` is null. A page that came with the site keeps its address; an added page
 * gets the address sent with it and can move to another one, with a redirect from the old one.
 */
export async function saveSitePage(slug: string | null, raw: unknown): Promise<SitePageResult> {
  const admin = await requireAdmin("content");
  const parsed = sitePageSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    let block: number | undefined;
    for (const i of parsed.error.issues) {
      const [field, index] = i.path;
      if (field === "blocks" && typeof index === "number") {
        block ??= index;
        fieldErrors.blocks ??= `Block ${index + 1}: ${i.message}`;
      } else fieldErrors[i.path.slice(0, 3).join(".")] ??= i.message;
    }
    return invalid(fieldErrors, block);
  }
  const { address, ...v } = parsed.data;
  const builtIn = slug !== null && isSitePageSlug(slug);
  const target = builtIn ? slug : (address ?? "");
  const db = serviceClient();

  if (!builtIn) {
    if (target.length < 2 || !PAGE_ADDRESS.test(target)) return invalid({ address: "Use lower-case letters, numbers and single hyphens, such as refund-rules" });
    const reserved = target === "new" ? "The admin uses this address to add pages. Use another address." : reservedReason(target);
    if (reserved) return invalid({ address: reserved });
    if (target !== slug) {
      const [{ data: page }, { data: redirect }] = await Promise.all([
        db.from("pages").select("id").eq("slug", target).maybeSingle(),
        db.from("redirects").select("to_path").eq("from_path", `/${target}`).maybeSingle(),
      ]);
      if (page) return invalid({ address: "A blog post or another page uses this address. Add a word or two." });
      // A redirect left by an earlier move of this page may be taken back; any other one belongs to another page.
      if (redirect && redirect.to_path !== `/${slug}`) return invalid({ address: "This address already opens another page. Use another address." });
    }
  }

  const now = new Date().toISOString();
  const content = { ...v, blocks: v.blocks && cleanPageBlocks(v.blocks) };
  const result = await changePages(db, (data) => {
    if (slug && !builtIn && !data.pages[slug]) return "This page has been deleted. Go back to the list of pages.";
    if (builtIn && data.removed.includes(slug)) return "This page was taken off the website. Put it back first, then change it.";
    if (target !== slug && data.pages[target]) return ADDRESS_TAKEN;
    const prev = slug ? data.pages[slug] : undefined;
    const base = prev ?? (builtIn ? builtInEntry(slug) : null);
    data.pages[target] = {
      ...content,
      updatedAt: now,
      changedAt: !base || visible(base) !== visible(content) ? now : prev?.changedAt ?? null,
      createdAt: prev?.createdAt ?? (builtIn ? null : now),
    };
    if (slug && slug !== target) delete data.pages[slug];
    return data;
  });
  if (!result.ok) return result.error === ADDRESS_TAKEN ? invalid({ address: ADDRESS_TAKEN }) : result;

  const prev = slug ? result.before.pages[slug] ?? null : null;
  const moved = slug !== null && slug !== target;
  if (moved) {
    // Old links keep working: the old address opens the new one, as when a blog post's address changes.
    await db.from("redirects").delete().eq("from_path", `/${target}`);
    await db.from("redirects").upsert({ from_path: `/${slug}`, to_path: `/${target}`, permanent: true, is_active: true }, { onConflict: "from_path" });
    await db.from("redirects").update({ to_path: `/${target}` }).eq("to_path", `/${slug}`);
  }
  await audit(admin, slug ? "update" : "create", "settings", `${SITE_PAGES_KEY}.${target}`, { before: prev, after: result.after.pages[target] });
  // The settings tag covers the page, the menus and the footer on every page, which all read the saved pages.
  revalidateContent([TAGS.settings, ...(moved ? [TAGS.pages] : [])], [`/${target}`, ...(moved ? [`/${slug}`] : []), "/sitemap.xml"]);
  const dropped = droppedImages(prev, result.after.pages[target]);
  if (dropped.length) after(() => deleteUnusedImages(dropped));
  return { ok: true, id: target };
}

/**
 * Takes a page off the website. An added page is deleted with its text and photos. A page that came with the site
 * leaves the website, the menus and the footer, and keeps its text, so Put back brings it back as it was.
 */
export async function deleteSitePage(slug: string): Promise<AdminResult> {
  const admin = await requireAdmin("content");
  const builtIn = isSitePageSlug(slug);
  const db = serviceClient();
  const result = await changePages(db, (data) => {
    if (builtIn) return { ...data, removed: [...new Set([...data.removed, slug])] };
    if (!data.pages[slug]) return "This page has already been deleted.";
    delete data.pages[slug];
    return data;
  });
  if (!result.ok) return result;

  if (builtIn) {
    await audit(admin, "update", "settings", `${SITE_PAGES_KEY}.${slug}`, { removed: true });
    revalidateContent([TAGS.settings], [`/${slug}`, "/sitemap.xml"]);
    return { ok: true };
  }
  const gone = result.before.pages[slug] ?? null;
  // Addresses that led to the page would now open "Page not found" through a redirect, so they go too.
  await db.from("redirects").delete().eq("to_path", `/${slug}`);
  await audit(admin, "delete", "settings", `${SITE_PAGES_KEY}.${slug}`, { before: gone });
  revalidateContent([TAGS.settings, TAGS.pages], [`/${slug}`, "/sitemap.xml"]);
  const images = [...imagesIn(gone)];
  if (images.length) after(() => deleteUnusedImages(images));
  return { ok: true };
}

/** Puts a page that came with the site back on the website, as it was when it was taken off. */
export async function restoreSitePage(slug: string): Promise<AdminResult> {
  const admin = await requireAdmin("content");
  if (!isSitePageSlug(slug)) return { ok: false, error: "Only pages that came with the site can be put back." };
  const result = await changePages(serviceClient(), (data) => ({ ...data, removed: data.removed.filter((s) => s !== slug) }));
  if (!result.ok) return result;
  await audit(admin, "update", "settings", `${SITE_PAGES_KEY}.${slug}`, { restored: true });
  revalidateContent([TAGS.settings], [`/${slug}`, "/sitemap.xml"]);
  return { ok: true };
}
