import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogPostForm } from "@/components/admin/blog-post-form";
import type { LinkOption } from "@/components/admin/rich-text-editor";
import { serviceClient } from "@/lib/supabase/admin";
import { escapeHtml } from "@/lib/security/sanitize";
import type { BlogPostInput } from "@/modules/admin/blog-actions";
import { requireAdmin } from "@/modules/auth/guard";
import { legacySectionsToHtml, type LegacySection } from "@/modules/cms/blog-html";
import { getSettings } from "@/modules/content/queries";

const EMPTY: BlogPostInput = {
  title: "", slug: "", status: "draft", hero_image_url: "", body: "", meta_title: "", meta_description: "",
  tags: [], structured_data: "", author_name: "", featured: false, faqs: [], vehicles: [], show_fares: false,
};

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
    db.from("vehicle_models").select("slug, name, availability").order("sort_order").then((r) => r.data ?? []),
    db.from("vehicle_categories").select("slug, name").order("sort_order").then((r) => r.data ?? []),
    db.from("pages").select("slug, type, title").eq("status", "published").order("type").order("title").then((r) => r.data ?? []),
    getSettings(),
  ]);
  if (!isNew && !post) notFound();

  const visible = models.filter((m) => m.availability !== "hidden");
  let initial = EMPTY;
  if (post) {
    // Older posts kept part of their content in page blocks and an intro field; fold both into the body.
    const legacy = sections.filter((s) => !["vehicle_cards", "pricing_table", "faq"].includes(s.kind));
    const cards = sections.find((s) => s.kind === "vehicle_cards");
    const picked = cards?.data?.modelSlugs;
    initial = {
      title: post.h1 || post.title,
      slug: post.slug,
      status: post.status === "published" ? "published" : "draft",
      hero_image_url: post.hero_image_url ?? "",
      body: `${post.intro ? `<p>${escapeHtml(post.intro)}</p>` : ""}${post.body ?? ""}${legacySectionsToHtml(legacy)}`,
      meta_title: post.meta_title ?? "",
      meta_description: post.meta_description ?? "",
      tags: post.tags ?? [],
      structured_data: post.structured_data ? JSON.stringify(post.structured_data, null, 2) : "",
      author_name: post.author_name ?? "",
      featured: Boolean(post.featured),
      faqs,
      vehicles: cards ? (Array.isArray(picked) && picked.length ? (picked as string[]) : visible.map((m) => m.slug)) : [],
      show_fares: sections.some((s) => s.kind === "pricing_table"),
    };
  }

  // Suggestions for the link and button dialogs: booking, fleet, vehicles and every published page.
  const links: LinkOption[] = [
    { href: "/book", label: "Booking form" },
    { href: "/fleet", label: "Fleet" },
    ...categories.map((c) => ({ href: `/fleet/${c.slug}`, label: c.name })),
    ...visible.map((m) => ({ href: `/vehicles/${m.slug}`, label: m.name })),
    { href: "/services", label: "Services" },
    ...pages.filter((p) => p.slug !== post?.slug).map((p) => ({ href: p.type === "blog" ? `/blog/${p.slug}` : `/${p.slug}`, label: p.title })),
    { href: "/blog", label: "Blog" },
    { href: "/contact", label: "Contact" },
  ];

  const previewUrl = !post ? null
    : post.status === "published" ? `/blog/${post.slug}`
    : `/api/preview?slug=${encodeURIComponent(post.slug)}&token=${post.preview_token}&type=blog`;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <Link href="/admin/blog" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Blog posts</Link>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-balance sm:text-2xl">{post ? post.h1 || post.title : "New post"}</h1>
      </div>
      <BlogPostForm
        id={post ? id : null}
        initial={initial}
        vehicles={[...visible, ...models.filter((m) => m.availability === "hidden" && initial.vehicles.includes(m.slug))].map(({ slug, name }) => ({ slug, name }))}
        links={links}
        meta={{ previewUrl, publishedAt: post?.published_at ?? null, siteName: site.name, justCreated: sp.created === "1" }}
      />
    </div>
  );
}
