import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { LinkOption } from "@/components/admin/rich-text-editor";
import { SeoPageForm, type InitialSeoPage } from "@/components/admin/seo-page-form";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";

const EMPTY: InitialSeoPage = {
  type: "service", status: "draft", h1: "", title: "", slug: "", intro: "", body: "", hero_image_url: "",
  meta_title: "", meta_description: "", tags: [], canonical_url: "", og_image_url: "", robots_index: true, robots_follow: true, structured_data: "",
  category_id: "", model_id: "", prefill_trip_type: "", route_origin: "", route_destination: "", route_distance_km: "", route_duration_text: "",
  route_verified: false, show_in_directory: true, featured: false, sort_order: 0, blocks: [], faqs: [],
};
const TYPES = new Set(["service", "route", "location", "vehicle_category", "vehicle", "custom"]);

export default async function SeoPageEditor({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("content");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = serviceClient();
  const [page, sections, faqs, categories, models, published] = await Promise.all([
    isNew ? null : db.from("pages").select("*").eq("id", id).maybeSingle().then((r) => r.data),
    isNew ? [] : db.from("page_sections").select("id, kind, heading, is_enabled, data").eq("page_id", id).order("sort_order").then((r) => r.data ?? []),
    isNew ? [] : db.from("faqs").select("question, answer").eq("page_id", id).order("sort_order").then((r) => r.data ?? []),
    db.from("vehicle_categories").select("id, slug, name").order("sort_order").then((r) => r.data ?? []),
    db.from("vehicle_models").select("id, slug, name, availability").order("sort_order").then((r) => r.data ?? []),
    db.from("pages").select("slug, type, title").eq("status", "published").order("type").order("title").then((r) => r.data ?? []),
  ]);
  if (!isNew && !page) notFound();
  if (page?.type === "blog") redirect(`/admin/blog/${id}`);

  const preset = sp.type && TYPES.has(sp.type) ? sp.type : null;
  const initial: InitialSeoPage = page
    ? {
        type: page.type,
        status: page.status === "published" ? "published" : "draft",
        h1: page.h1 ?? "",
        title: page.title === page.h1 ? "" : page.title ?? "",
        slug: page.slug,
        intro: page.intro ?? "",
        body: page.body ?? "",
        hero_image_url: page.hero_image_url ?? "",
        meta_title: page.meta_title ?? "",
        meta_description: page.meta_description ?? "",
        tags: page.tags ?? [],
        canonical_url: page.canonical_url ?? "",
        og_image_url: page.og_image_url ?? "",
        robots_index: page.robots_index,
        robots_follow: page.robots_follow,
        structured_data: page.structured_data ? JSON.stringify(page.structured_data, null, 2) : "",
        category_id: page.category_id ?? "",
        model_id: page.model_id ?? "",
        prefill_trip_type: page.prefill_trip_type ?? "",
        route_origin: page.route_origin ?? "",
        route_destination: page.route_destination ?? "",
        route_distance_km: page.route_distance_km ? String(page.route_distance_km) : "",
        route_duration_text: page.route_duration_text ?? "",
        route_verified: Boolean(page.route_verified),
        show_in_directory: Boolean(page.show_in_directory),
        featured: Boolean(page.featured),
        sort_order: page.sort_order ?? 0,
        blocks: sections.map((s) => ({ id: s.id, kind: s.kind, heading: s.heading ?? "", is_enabled: s.is_enabled, data: (s.data ?? {}) as Record<string, unknown> })),
        faqs,
      }
    : { ...EMPTY, ...(preset ? { type: preset as InitialSeoPage["type"] } : {}) };

  const visible = models.filter((m) => m.availability !== "hidden");
  // Suggestions for links and buttons in the editor: booking, fleet, vehicles and every published page.
  const links: LinkOption[] = [
    { href: "/book", label: "Booking form" },
    { href: "/fleet", label: "Fleet" },
    ...categories.map((c) => ({ href: `/fleet/${c.slug}`, label: c.name })),
    ...visible.map((m) => ({ href: `/vehicles/${m.slug}`, label: m.name })),
    { href: "/services", label: "Services" },
    ...published
      .filter((p) => p.slug !== page?.slug && p.type !== "vehicle_category" && p.type !== "vehicle")
      .map((p) => ({ href: p.type === "blog" ? `/blog/${p.slug}` : `/${p.slug}`, label: p.title })),
    { href: "/blog", label: "Blog" },
    { href: "/contact", label: "Contact" },
  ];

  const owner = page?.type === "vehicle" ? models.find((m) => m.id === page.model_id) : page?.type === "vehicle_category" ? categories.find((c) => c.id === page.category_id) : null;
  const liveUrl = !page ? null : page.type === "vehicle" ? (owner ? `/vehicles/${owner.slug}` : null) : page.type === "vehicle_category" ? (owner ? `/fleet/${owner.slug}` : null) : `/${page.slug}`;
  const previewUrl = page ? `/api/preview?slug=${encodeURIComponent(page.slug)}&token=${page.preview_token}&type=${page.type}` : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <Link href="/admin/pages" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← SEO pages</Link>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-balance sm:text-2xl">{page ? page.h1 || page.title : "New page"}</h1>
      </div>
      <SeoPageForm
        id={page ? id : null}
        initial={initial}
        categories={categories}
        models={[...visible, ...models.filter((m) => m.availability === "hidden" && m.id === page?.model_id)].map(({ id: mid, slug, name }) => ({ id: mid, slug, name }))}
        links={links}
        meta={{ previewUrl, liveUrl, publishedAt: page?.published_at ?? null, justCreated: sp.created === "1" }}
      />
    </div>
  );
}
