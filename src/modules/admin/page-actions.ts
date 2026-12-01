"use server";

import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { requireAdmin } from "@/modules/auth/guard";
import { textExcerpt } from "@/modules/cms/blog-html";
import { audit } from "./audit";
import { parseJsonLd } from "./json-ld";
import { revalidateContent } from "./revalidate";

const KINDS = ["rich_text", "gallery", "pricing_table", "vehicle_cards", "itinerary", "attractions", "route_info", "faq", "internal_links", "cta", "benefits", "comparison", "booking_form"] as const;
const TYPES = ["service", "route", "location", "vehicle_category", "vehicle", "custom"] as const;
const TRIPS = ["round_trip", "one_way", "local", "airport"] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;
/** First path segments that belong to other parts of the site, so a page there would never show. */
const TAKEN = new Set(["admin", "api", "blog", "book", "booking", "contact", "fleet", "vehicles", "_next"]);

const text = (max: number, label: string) => z.string().trim().max(max, `${label} can be at most ${max} characters`);
const link = (label: string) => text(500, label).refine((v) => !v || v.startsWith("/") || v.startsWith("https://"), "Use a link that starts with https:// or /");

const blockSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(KINDS),
  heading: z.string().trim().max(200, "Keep block headings under 200 characters"),
  is_enabled: z.boolean(),
  data: z.record(z.unknown()).refine((d) => JSON.stringify(d).length < 100_000, "A block is too large to save"),
});

const pageSchema = z.object({
  type: z.enum(TYPES),
  status: z.enum(["draft", "published"]),
  h1: z.string().trim().min(3, "Add a page heading").max(140, "Keep the heading under 140 characters"),
  title: text(120, "Short name"),
  slug: z.string().trim().max(120, "Keep the address under 120 characters"),
  intro: text(400, "Opening line"),
  body: z.string().max(200_000, "The content is too long to save"),
  hero_image_url: link("Image link"),
  meta_title: text(70, "Search title"),
  meta_description: text(170, "Description"),
  tags: z.array(z.string().trim().min(1).max(60)).max(20, "Use up to 20 keywords"),
  canonical_url: link("Main address"),
  og_image_url: link("Share image link"),
  robots_index: z.boolean(),
  robots_follow: z.boolean(),
  structured_data: z.string().max(20_000, "Schema is too long"),
  category_id: z.union([z.literal(""), z.string().uuid()]),
  model_id: z.union([z.literal(""), z.string().uuid()]),
  prefill_trip_type: z.union([z.literal(""), z.enum(TRIPS)]),
  route_origin: text(80, "From"),
  route_destination: text(80, "To"),
  route_distance_km: z.string().trim().regex(/^\d{0,4}$/, "Use whole kilometres, e.g. 145"),
  route_duration_text: text(40, "Drive time"),
  route_verified: z.boolean(),
  show_in_directory: z.boolean(),
  featured: z.boolean(),
  sort_order: z.number().int().min(-9999).max(9999),
  blocks: z.array(blockSchema).max(40, "Use up to 40 blocks"),
  faqs: z.array(z.object({
    question: z.string().trim().min(3, "Each FAQ needs a question").max(300),
    answer: z.string().trim().min(2, "Each FAQ needs an answer").max(3000),
  })).max(40, "Use up to 40 FAQs"),
}).superRefine((v, ctx) => {
  if (v.type === "vehicle_category" && !v.category_id) ctx.addIssue({ code: "custom", path: ["category_id"], message: "Pick the vehicle type this page adds to" });
  if (v.type === "vehicle" && !v.model_id) ctx.addIssue({ code: "custom", path: ["model_id"], message: "Pick the vehicle this page adds to" });
  if (v.type === "vehicle_category" || v.type === "vehicle") return; // these get their address from the vehicle
  if (!SLUG.test(v.slug)) ctx.addIssue({ code: "custom", path: ["slug"], message: "Use lowercase words joined by hyphens, e.g. services/wedding-transport" });
  else if (v.slug === "services" || TAKEN.has(v.slug.split("/")[0]!)) ctx.addIssue({ code: "custom", path: ["slug"], message: "This address is used by another part of the site. Pick another." });
});

export type SeoPageInput = z.input<typeof pageSchema>;
export type SeoPageResult = { ok: true; id: string } | { ok: false; error: string; fieldErrors?: Record<string, string>; id?: string };

const uuid = z.string().uuid();

/** Drop empty strings and empty lists so blocks store only what was filled in; sanitize rich text. */
function cleanBlockData(kind: string, data: Record<string, unknown>) {
  const out = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)));
  if (kind === "rich_text" && typeof out.html === "string") out.html = sanitizeRichText(out.html);
  return out;
}

/** Save an SEO page with its blocks and FAQs in one go. */
export async function saveSeoPage(id: string | null, raw: unknown): Promise<SeoPageResult> {
  const admin = await requireAdmin("content");
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "Invalid page" };

  const parsed = pageSchema.safeParse(raw);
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
  if (id && (!before || before.type === "blog")) return { ok: false, error: "Page not found" };

  // Vehicle type and vehicle pages show on the fleet or vehicle page, so their address comes from the vehicle.
  const attached = v.type === "vehicle_category" || v.type === "vehicle";
  let slug = v.slug;
  let livePath = `/${v.slug}`;
  if (attached) {
    const { data: owner } = v.type === "vehicle"
      ? await db.from("vehicle_models").select("slug").eq("id", v.model_id).maybeSingle()
      : await db.from("vehicle_categories").select("slug").eq("id", v.category_id).maybeSingle();
    if (!owner) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: { [v.type === "vehicle" ? "model_id" : "category_id"]: "That vehicle no longer exists" } };
    slug = `${v.type === "vehicle" ? "vehicle" : "vehicle-type"}-${owner.slug}`;
    livePath = v.type === "vehicle" ? `/vehicles/${owner.slug}` : `/fleet/${owner.slug}`;
  }

  const body = sanitizeRichText(v.body).replace(/(<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>\s*)+$/g, "").trim();
  const data: Record<string, unknown> = {
    type: v.type,
    status: v.status,
    h1: v.h1,
    title: v.title || v.h1,
    slug,
    intro: v.intro || null,
    body: body || null,
    excerpt: v.meta_description || v.intro || textExcerpt(body) || null,
    hero_image_url: v.hero_image_url || null,
    meta_title: v.meta_title || null,
    meta_description: v.meta_description || null,
    tags: [...new Set(v.tags)],
    canonical_url: v.canonical_url || null,
    og_image_url: v.og_image_url || null,
    robots_index: v.robots_index,
    robots_follow: v.robots_follow,
    structured_data: schema.value,
    category_id: v.type === "vehicle_category" ? v.category_id : null,
    model_id: v.type === "vehicle" ? v.model_id : null,
    prefill_trip_type: v.prefill_trip_type || null,
    route_origin: v.type === "route" ? v.route_origin || null : null,
    route_destination: v.type === "route" || v.type === "location" ? v.route_destination || null : null,
    route_distance_km: v.type === "route" && v.route_distance_km ? Number(v.route_distance_km) : null,
    route_duration_text: v.type === "route" ? v.route_duration_text || null : null,
    route_verified: v.type === "route" && v.route_verified,
    show_in_directory: !attached && v.show_in_directory,
    featured: v.featured,
    sort_order: v.sort_order,
  };
  if (v.status === "published") data.published_at = before?.published_at ?? new Date().toISOString();

  const res = id
    ? await db.from("pages").update(data).eq("id", id).select("id").single()
    : await db.from("pages").insert(data).select("id").single();
  if (res.error) {
    if (!res.error.message.includes("duplicate key")) return { ok: false, error: "Save failed. Please try again." };
    const field = attached ? (v.type === "vehicle" ? "model_id" : "category_id") : "slug";
    const message = attached ? "This vehicle already has a page. Edit that one instead." : "Another page already uses this address. Change it slightly.";
    return { ok: false, error: message, fieldErrors: { [field]: message } };
  }
  const pageId = res.data.id as string;
  const partial = (what: string): SeoPageResult => ({ ok: false, id: pageId, error: `The page was saved but its ${what} were not. Save again to retry.` });

  // Blocks: keep ids of existing blocks, add new ones, remove the rest, in the order shown.
  const row = (b: (typeof v.blocks)[number], i: number) => ({ page_id: pageId, kind: b.kind, heading: b.heading || null, is_enabled: b.is_enabled, data: cleanBlockData(b.kind, b.data), sort_order: i + 1 });
  const existing = v.blocks.flatMap((b, i) => (b.id ? [{ id: b.id, ...row(b, i) }] : []));
  const added = v.blocks.flatMap((b, i) => (b.id ? [] : [row(b, i)]));
  const keep = existing.map((r) => r.id);
  const removeOld = db.from("page_sections").delete().eq("page_id", pageId);
  const { error: delErr } = keep.length ? await removeOld.not("id", "in", `(${keep.join(",")})`) : await removeOld;
  if (delErr) return partial("blocks");
  if (existing.length && (await db.from("page_sections").upsert(existing, { onConflict: "id" })).error) return partial("blocks");
  if (added.length && (await db.from("page_sections").insert(added)).error) return partial("blocks");

  // FAQs: replace the list in the order shown.
  const { error: faqDelErr } = await db.from("faqs").delete().eq("page_id", pageId);
  if (faqDelErr) return partial("FAQs");
  if (v.faqs.length && (await db.from("faqs").insert(v.faqs.map((f, i) => ({ page_id: pageId, question: f.question, answer: f.answer, sort_order: i, is_published: true })))).error) return partial("FAQs");

  // Renaming a live page: send the old address to the new one so links and search results keep working.
  const moved = before && !attached && before.slug !== slug && before.status === "published";
  if (moved) {
    await db.from("redirects").delete().eq("from_path", `/${slug}`);
    await db.from("redirects").upsert({ from_path: `/${before.slug}`, to_path: `/${slug}`, permanent: true, is_active: true }, { onConflict: "from_path" });
    await db.from("redirects").update({ to_path: `/${slug}` }).eq("to_path", `/${before.slug}`);
  }

  await audit(admin, id ? "update" : "create", "pages", pageId, { before, after: { ...data, body: `${body.length} chars`, blocks: v.blocks.map((b) => b.kind), faqs: v.faqs.length } });
  revalidateContent(["pages", "faqs"], [livePath, moved ? `/${before.slug}` : "", v.type === "service" ? "/services" : "", "/", "/sitemap.xml"].filter(Boolean));
  return { ok: true, id: pageId };
}

export async function deleteSeoPage(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin("content");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid page" };
  const db = serviceClient();
  const { data: before } = await db.from("pages").select("*").eq("id", id).neq("type", "blog").maybeSingle();
  if (!before) return { ok: false, error: "Page not found" };
  const { error } = await db.from("pages").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete the page" };
  await audit(admin, "delete", "pages", id, { before });
  revalidateContent(["pages", "faqs"], [`/${before.slug}`, "/services", "/", "/sitemap.xml"]);
  return { ok: true };
}
