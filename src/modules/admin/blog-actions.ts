"use server";

import { after } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { blocksSchema, blocksToHtml, cleanBlocks, type VehicleNames } from "@/modules/cms/blog-blocks";
import { textExcerpt } from "@/modules/cms/blog-html";
import { reservedReason } from "@/modules/content/reserved-paths";
import { readSitePages, SITE_PAGES_KEY } from "@/modules/content/site-pages";
import { audit } from "./audit";
import { parseJsonLd } from "./json-ld";
import { deleteUnusedImages, imagesIn } from "./media-cleanup";
import { revalidateContent } from "./revalidate";


const optional = (max: number, label: string) => z.string().trim().max(max, `${label} can be at most ${max} characters`);

const postSchema = z.object({
  title: z.string().trim().min(3, "Add a title").max(140, "Keep the title under 140 characters"),
  slug: z.string().trim().min(2, "Add a URL").max(100, "Keep the URL under 100 characters")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens")
    // Posts sit at /<slug>, so a post can't take the address of the site's routes, the company pages and policies,
    // or an address next.config.ts redirects. Pages added in the admin are checked when the post is saved.
    .refine((s) => !reservedReason(s), "Another part of the website uses this URL. Add a word or two."),
  status: z.enum(["draft", "published"]),
  hero_image_url: optional(500, "Image link").refine((v) => !v || v.startsWith("/") || v.startsWith("https://"), "Use an https:// link or a /images/ path"),
  intro: optional(300, "Summary"),
  blocks: blocksSchema,
  meta_title: optional(70, "SEO title"),
  meta_description: optional(170, "Description"),
  tags: z.array(z.string().trim().min(1).max(60)).max(20, "Use up to 20 keywords"),
  structured_data: z.string().max(20_000, "Schema is too long"),
  author_name: optional(80, "Author"),
  featured: z.boolean(),
  faqs: z.array(z.object({
    question: z.string().trim().min(3, "Each FAQ needs a question").max(300),
    answer: z.string().trim().min(2, "Each FAQ needs an answer").max(3000),
  })).max(40),
});

export type BlogPostInput = z.input<typeof postSchema>;
/**
 * On a partial failure the post may already exist, so the error can carry its id. `block` is the index of the
 * content block a `blocks` error is about.
 */
export type BlogSaveResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string>; block?: number; id?: string };

const uuid = z.string().uuid();
/** Where a post keeps images: thumbnail, share image, blocks, HTML copy, schema, older sections and FAQ answers. */
const IMAGE_COLS = "hero_image_url, og_image_url, body, blocks, structured_data, sections:page_sections(data), faqs(answer)";

/** Create or update a blog post with its blocks and FAQs in one save. */
export async function saveBlogPost(id: string | null, raw: unknown): Promise<BlogSaveResult> {
  const admin = await requireAdmin("content");
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "Invalid post" };

  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    let block: number | undefined;
    for (const i of parsed.error.issues) {
      const [field, index] = i.path;
      if (field === "blocks" && typeof index === "number") {
        block ??= index;
        fieldErrors.blocks ??= `Block ${index + 1}: ${i.message}`;
      } else fieldErrors[String(field)] ??= i.message;
    }
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors, block };
  }
  const v = parsed.data;
  const schema = parseJsonLd(v.structured_data);
  if (!schema.ok) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { structured_data: schema.error } };

  const db = serviceClient();
  const before = id ? (await db.from("pages").select("id, slug, type, status, published_at").eq("id", id).maybeSingle()).data : null;
  if (id && (!before || before.type !== "blog")) return { ok: false, error: "Post not found" };
  // A page added in Admin → Content → Company & policy pages may sit at this address.
  const ownPages = await db.from("settings").select("value").eq("key", SITE_PAGES_KEY).maybeSingle();
  if (readSitePages(ownPages.data?.value).pages[v.slug]) {
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { slug: "A company or policy page uses this URL. Add a word or two." } };
  }
  // The images the post shows before this save. Any it drops are deleted once the save is done.
  const shown = id ? imagesIn((await db.from("pages").select(IMAGE_COLS).eq("id", id).maybeSingle()).data) : new Set<string>();

  const blocks = cleanBlocks(v.blocks);
  // Vehicle names make the HTML copy's links readable; only needed when the post shows vehicles.
  const names: VehicleNames = { categories: {}, models: {} };
  if (blocks.some((b) => b.type === "vehicles")) {
    const [cats, models] = await Promise.all([
      db.from("vehicle_categories").select("slug, name").then((r) => r.data ?? []),
      db.from("vehicle_models").select("slug, name").then((r) => r.data ?? []),
    ]);
    for (const c of cats) names.categories[c.slug] = c.name;
    for (const m of models) names.models[m.slug] = m.name;
  }
  const body = blocksToHtml(blocks, names);
  const data: Record<string, unknown> = {
    type: "blog",
    title: v.title,
    h1: v.title,
    slug: v.slug,
    status: v.status,
    hero_image_url: v.hero_image_url || null,
    blocks,
    body,
    intro: v.intro || null,
    excerpt: v.intro || v.meta_description || textExcerpt(body) || null,
    meta_title: v.meta_title || null,
    meta_description: v.meta_description || null,
    tags: [...new Set(v.tags)],
    structured_data: schema.value,
    author_name: v.author_name || null,
    featured: v.featured,
  };
  if (v.status === "published") data.published_at = before?.published_at ?? new Date().toISOString();

  const res = id
    ? await db.from("pages").update(data).eq("id", id).select("id").single()
    : await db.from("pages").insert(data).select("id").single();
  if (res.error) {
    return res.error.message.includes("duplicate key")
      ? { ok: false, error: "Another page already uses this URL", fieldErrors: { slug: "Another page already uses this URL. Change it slightly." } }
      : { ok: false, error: "Save failed. Please try again." };
  }
  const pageId = res.data.id as string;

  // FAQs: replace the whole list in the order shown.
  const { error: faqDelErr } = await db.from("faqs").delete().eq("page_id", pageId);
  const { error: faqErr } = faqDelErr || !v.faqs.length
    ? { error: faqDelErr }
    : await db.from("faqs").insert(v.faqs.map((f, i) => ({ page_id: pageId, question: f.question, answer: f.answer, sort_order: i, is_published: true })));
  if (faqErr) return { ok: false, id: pageId, error: "The post was saved but the FAQs were not. Save again to retry." };

  // Older posts kept vehicle cards and other parts as page sections. The editor turned them into blocks, so
  // they go now; leaving them would show those parts twice.
  await db.from("page_sections").delete().eq("page_id", pageId);

  // Renaming a published post: send the old URL to the new one so links and search results keep working.
  const moved = before && before.slug !== v.slug && before.status === "published";
  if (moved) {
    await db.from("redirects").delete().eq("from_path", `/${v.slug}`);
    await db.from("redirects").upsert({ from_path: `/${before.slug}`, to_path: `/${v.slug}`, permanent: true, is_active: true }, { onConflict: "from_path" });
    await db.from("redirects").update({ to_path: `/${v.slug}` }).eq("to_path", `/${before.slug}`);
  }

  await audit(admin, id ? "update" : "create", "pages", pageId, { before, after: { ...data, blocks: blocks.length, body: `${body.length} chars`, faqs: v.faqs.length } });
  revalidateContent(["pages", "faqs"], [`/${v.slug}`, moved ? `/${before.slug}` : "", "/blog", "/", "/sitemap.xml"].filter(Boolean));
  const kept = imagesIn(data, v.faqs);
  const dropped = [...shown].filter((i) => !kept.has(i));
  if (dropped.length) after(() => deleteUnusedImages(dropped));
  return { ok: true, id: pageId };
}

export async function deleteBlogPost(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin("content");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid post" };
  const db = serviceClient();
  const { data: before } = await db.from("pages").select("*").eq("id", id).eq("type", "blog").maybeSingle();
  if (!before) return { ok: false, error: "Post not found" };
  // Its sections and FAQs are deleted with it, so collect their images first.
  const { data: parts } = await db.from("pages").select("sections:page_sections(data), faqs(answer)").eq("id", id).maybeSingle();
  const images = imagesIn(before, parts);
  const { error } = await db.from("pages").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete the post" };
  await audit(admin, "delete", "pages", id, { before });
  revalidateContent(["pages", "faqs"], [`/${before.slug}`, "/blog", "/", "/sitemap.xml"]);
  // Its images go too, unless other content still shows them.
  if (images.size) after(() => deleteUnusedImages(images));
  return { ok: true };
}
