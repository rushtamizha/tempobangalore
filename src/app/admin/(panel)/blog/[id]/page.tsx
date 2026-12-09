import { RecordHeader } from "@/components/admin/ui";
import { notFound } from "next/navigation";
import { BlogPostForm } from "@/components/admin/blog-post-form";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import type { LinkOption } from "@/components/admin/inline-text-field";
import { serviceClient } from "@/lib/supabase/admin";
import { deleteBlogPost, type BlogPostInput } from "@/modules/admin/blog-actions";
import { requireAdmin } from "@/modules/auth/guard";
import { readBlocks, type Block } from "@/modules/cms/blog-blocks";
import { htmlToBlocks, legacySectionsToHtml, type LegacySection } from "@/modules/cms/blog-html";
import { ATTACHED_PAGE_TYPES, pagePath } from "@/modules/cms/seo";
import { getSettings } from "@/modules/content/queries";
import { DELETE_TEXT } from "@/modules/crm/shared";

const EMPTY: BlogPostInput = {
  title: "", slug: "", status: "draft", hero_image_url: "", intro: "", blocks: [], meta_title: "", meta_description: "",
  tags: [], structured_data: "", author_name: "", featured: false, faqs: [],
};

/**
 * An older post as blocks: its HTML body and text sections become headings, paragraphs and so on, and its
 * vehicle cards and fare table become one vehicles block at the end, where the old editor showed them.
 */
function legacyBlocks(body: string, sections: LegacySection[]): Block[] {
  const shown = sections.filter((s) => s.is_enabled !== false);
  const cards = shown.find((s) => s.kind === "vehicle_cards");
  const fares = shown.some((s) => s.kind === "pricing_table");
  const picked = cards?.data?.modelSlugs;
  const blocks = htmlToBlocks(body + legacySectionsToHtml(shown.filter((s) => !["vehicle_cards", "pricing_table", "faq"].includes(s.kind))));
  if (cards?.heading) blocks.push({ type: "heading", level: 2, text: cards.heading });
  if (cards || fares) {
    const models = Array.isArray(picked) ? picked.filter((s): s is string => typeof s === "string" && /^[a-z0-9-]{1,80}$/.test(s)) : [];
    blocks.push({ type: "vehicles", show: "models", categories: [], models, fares });
  }
  return blocks;
}

export default async function BlogPostEditor({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("content");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = serviceClient();
  const [post, faqs, sections, models, categories, pages, { site }] = await Promise.all([
    isNew ? null : db.from("pages").select("*").eq("id", id).eq("type", "blog").maybeSingle().then((r) => r.data),
    isNew ? [] : db.from("faqs").select("question, answer").eq("page_id", id).order("sort_order").then((r) => r.data ?? []),
    isNew ? [] : db.from("page_sections").select("kind, heading, is_enabled, data").eq("page_id", id).order("sort_order").then((r) => (r.data ?? []) as LegacySection[]),
    db.from("vehicle_models").select("slug, name, availability, category_id").order("sort_order").then((r) => r.data ?? []),
    db.from("vehicle_categories").select("id, slug, name").order("sort_order").then((r) => r.data ?? []),
    db.from("pages").select("slug, type, title").eq("status", "published").order("type").order("title").then((r) => r.data ?? []),
    getSettings(),
  ]);
  if (!isNew && !post) notFound();

  let initial = EMPTY;
  let converted = false;
  if (post) {
    const saved = readBlocks(post.blocks);
    const blocks = saved.length ? saved : legacyBlocks(post.body ?? "", sections);
    converted = !saved.length && blocks.length > 0;
    initial = {
      title: post.h1 || post.title,
      slug: post.slug,
      status: post.status === "published" ? "published" : "draft",
      hero_image_url: post.hero_image_url ?? "",
      intro: post.intro ?? "",
      blocks,
      meta_title: post.meta_title ?? "",
      meta_description: post.meta_description ?? "",
      tags: post.tags ?? [],
      structured_data: post.structured_data ? JSON.stringify(post.structured_data, null, 2) : "",
      author_name: post.author_name ?? "",
      featured: Boolean(post.featured),
      faqs,
    };
  }

  // Hidden vehicles only appear in the picker when the post already shows them.
  const shown = new Set(initial.blocks.flatMap((b) => (b.type === "vehicles" ? b.models : [])));
  const categorySlug = new Map(categories.map((c) => [c.id, c.slug]));
  const vehicles = models
    .filter((m) => m.availability !== "hidden" || shown.has(m.slug))
    .map((m) => ({ slug: m.slug, name: m.name, category: categorySlug.get(m.category_id) ?? "" }));
  const visible = models.filter((m) => m.availability !== "hidden");

  // Suggestions for links and buttons: booking, fleet, vehicles and every published page. Vehicle type and
  // vehicle pages already appear as their /fleet and /vehicles addresses, so they are left out of the pages.
  const links: LinkOption[] = [
    { href: "/book", label: "Booking form" },
    { href: "/fleet", label: "Fleet" },
    ...categories.map((c) => ({ href: `/fleet/${c.slug}`, label: c.name })),
    ...visible.map((m) => ({ href: `/vehicles/${m.slug}`, label: m.name })),
    { href: "/services", label: "Services" },
    ...pages
      .filter((p) => !ATTACHED_PAGE_TYPES.includes(p.type) && !(p.type === "blog" && p.slug === post?.slug))
      .map((p) => ({ href: pagePath(p), label: p.title })),
    { href: "/blog", label: "Blog" },
    { href: "/contact", label: "Contact" },
  ].filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i);

  const previewUrl = !post ? null
    : post.status === "published" ? `/${post.slug}`
    : `/api/preview?slug=${encodeURIComponent(post.slug)}&token=${post.preview_token}`;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/blog", label: "Blog posts" }} title={post ? post.h1 || post.title : "New post"}
        status={post ? { tone: post.status === "published" ? "green" : "slate", label: post.status === "published" ? "Published" : "Draft" } : undefined}
        subtitle={post ? `/${post.slug}` : "Write the post in blocks, add a thumbnail and search details, then publish it."}
        actions={post ? (
          <DeleteRecord noun="post" name={`“${post.h1 || post.title}”`} action={deleteBlogPost.bind(null, id)} doneHref="/admin/blog" description={DELETE_TEXT.post} />
        ) : undefined} />
      <BlogPostForm
        id={post ? id : null}
        initial={initial}
        categories={categories.map(({ slug, name }) => ({ slug, name }))}
        vehicles={vehicles}
        links={links}
        meta={{ previewUrl, publishedAt: post?.published_at ?? null, siteName: site.name, justCreated: sp.created === "1", converted }}
      />
    </div>
  );
}
