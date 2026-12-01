"use server";

import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { requireAdmin } from "@/modules/auth/guard";
import { textExcerpt } from "@/modules/cms/blog-html";
import { audit } from "./audit";
import { parseJsonLd } from "./json-ld";
import { revalidateContent } from "./revalidate";

const optional = (max: number, label: string) => z.string().trim().max(max, `${label} can be at most ${max} characters`);

const postSchema = z.object({
  title: z.string().trim().min(3, "Add a title").max(140, "Keep the title under 140 characters"),
  slug: z.string().trim().min(2, "Add a URL").max(100, "Keep the URL under 100 characters")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens"),
  status: z.enum(["draft", "published"]),
  hero_image_url: optional(500, "Image link").refine((v) => !v || v.startsWith("/") || v.startsWith("https://"), "Use an https:// link or a /images/ path"),
  body: z.string().max(200_000, "The post is too long to save"),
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
  vehicles: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(40),
  show_fares: z.boolean(),
});

export type BlogPostInput = z.input<typeof postSchema>;
/** On a partial failure the post may already exist, so the error can carry its id. */
export type BlogSaveResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string>; id?: string };

const uuid = z.string().uuid();

/** Create or update a blog post with its FAQs, vehicle cards and fare table in one save. */
export async function saveBlogPost(id: string | null, raw: unknown): Promise<BlogSaveResult> {
  const admin = await requireAdmin("content");
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "Invalid post" };

  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please fix the highlighted fields", fieldErrors };
  }
  const v = parsed.data;
  const schema = parseJsonLd(v.structured_data);
  if (!schema.ok) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { structured_data: schema.error } };

  const db = serviceClient();
  const before = id ? (await db.from("pages").select("id, slug, type, status, published_at").eq("id", id).maybeSingle()).data : null;
  if (id && (!before || before.type !== "blog")) return { ok: false, error: "Post not found" };

  // Drop the empty paragraphs the editor leaves at the end.
  const body = sanitizeRichText(v.body).replace(/(<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>\s*)+$/g, "").trim();
  const data: Record<string, unknown> = {
    type: "blog",
    title: v.title,
    h1: v.title,
    slug: v.slug,
    status: v.status,
    hero_image_url: v.hero_image_url || null,
    body,
    intro: null,
    excerpt: v.meta_description || textExcerpt(body) || null,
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

  // Vehicle cards and the fare table are the only blocks a post keeps; everything else lives in the body.
  const { data: oldSections } = await db.from("page_sections").select("kind, heading").eq("page_id", pageId);
  const heading = (kind: string, fallback: string) => oldSections?.find((s) => s.kind === kind)?.heading ?? fallback;
  const { data: known } = v.vehicles.length ? await db.from("vehicle_models").select("slug").in("slug", v.vehicles) : { data: [] };
  const modelSlugs = v.vehicles.filter((s) => known?.some((k) => k.slug === s));
  const sections = [
    ...(modelSlugs.length ? [{ kind: "vehicle_cards", heading: heading("vehicle_cards", "Vehicles you can book"), data: { modelSlugs } }] : []),
    ...(v.show_fares ? [{ kind: "pricing_table", heading: heading("pricing_table", "Current tariff"), data: {} }] : []),
  ].map((s, i) => ({ ...s, page_id: pageId, is_enabled: true, sort_order: i + 1 }));
  const { error: secDelErr } = await db.from("page_sections").delete().eq("page_id", pageId);
  if (!secDelErr && sections.length) await db.from("page_sections").insert(sections);

  // Renaming a published post: send the old URL to the new one so links and search results keep working.
  const moved = before && before.slug !== v.slug && before.status === "published";
  if (moved) {
    await db.from("redirects").delete().eq("from_path", `/blog/${v.slug}`);
    await db.from("redirects").upsert({ from_path: `/blog/${before.slug}`, to_path: `/blog/${v.slug}`, permanent: true, is_active: true }, { onConflict: "from_path" });
    await db.from("redirects").update({ to_path: `/blog/${v.slug}` }).eq("to_path", `/blog/${before.slug}`);
  }

  await audit(admin, id ? "update" : "create", "pages", pageId, { before, after: { ...data, body: `${body.length} chars`, faqs: v.faqs.length, vehicles: modelSlugs, show_fares: v.show_fares } });
  revalidateContent(["pages", "faqs"], [`/blog/${v.slug}`, moved ? `/blog/${before.slug}` : "", "/blog", "/", "/sitemap.xml"].filter(Boolean));
  return { ok: true, id: pageId };
}

export async function deleteBlogPost(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin("content");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid post" };
  const db = serviceClient();
  const { data: before } = await db.from("pages").select("*").eq("id", id).eq("type", "blog").maybeSingle();
  if (!before) return { ok: false, error: "Post not found" };
  const { error } = await db.from("pages").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete the post" };
  await audit(admin, "delete", "pages", id, { before });
  revalidateContent(["pages", "faqs"], [`/blog/${before.slug}`, "/blog", "/", "/sitemap.xml"]);
  return { ok: true };
}
