import Link from "next/link";
import { ExternalLink, FileText, Plus, RotateCcw, Search } from "lucide-react";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { Pager, SegmentedTabs } from "@/components/admin/list-ui";
import { ResourceRows, type ResourceRow } from "@/components/admin/resource-rows";
import { EmptyState, PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import { deleteBlogPost } from "@/modules/admin/blog-actions";
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { leadText, scoreSeo, scoreTone } from "@/modules/cms/seo-score";
import { DELETE_TEXT } from "@/modules/crm/shared";

const TABS = [["", "All"], ["published", "Published"], ["draft", "Drafts"]] as const;

/** Blog posts in the Bookings list style: status tabs with counts, search, rows with a quick view, numbered pages. */
export default async function BlogPostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin("content");
  const sp = await searchParams;
  const status = sp.status === "published" || sp.status === "draft" ? sp.status : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const db = serviceClient();
  let q = db.from("pages")
    .select("id, slug, title, h1, status, hero_image_url, featured, published_at, updated_at, meta_title, meta_description, tags, intro, body, faqs(question, answer)", { count: "exact" })
    .eq("type", "blog")
    .order("updated_at", { ascending: false });
  if (status === "published") q = q.eq("status", "published");
  if (status === "draft") q = q.neq("status", "published");
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) q = q.or(`title.ilike.%${term}%,h1.ilike.%${term}%,slug.ilike.%${term}%`);
  const [{ data, count }, { data: all }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db.from("pages").select("status").eq("type", "blog"),
  ]);
  const posts = data ?? [];
  const published = (all ?? []).filter((p) => p.status === "published").length;
  const counts: Record<string, number> = { "": all?.length ?? 0, published, draft: (all?.length ?? 0) - published };
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  const reset = status ? `/admin/blog?status=${status}` : "/admin/blog";

  const rows: ResourceRow[] = posts.map((p) => {
    const live = p.status === "published";
    const seo = scoreSeo({
      // Same inputs as the post editor's score: `body` holds the HTML copy of the blocks, `intro` the summary.
      keyword: p.tags?.[0] ?? "", heading: p.h1 || p.title, seoTitle: p.meta_title || p.h1 || p.title, description: p.meta_description || p.intro || leadText(p.body ?? ""),
      intro: p.intro ?? "", slug: p.slug, html: p.body ?? "", image: p.hero_image_url ?? "", faqs: p.faqs ?? [], minWords: 600,
    }).score;
    const state = live ? <Badge key="state" tone="green">Published</Badge> : <Badge key="state" tone="slate">Draft</Badge>;
    const score = <Badge key="seo" tone={scoreTone(seo).tone} className="tabular-nums">SEO {seo}</Badge>;
    return {
      id: p.id, href: `/admin/blog/${p.id}`, titleText: p.h1 || p.title, title: p.h1 || p.title, sub: `/${p.slug}`, thumb: p.hero_image_url || null,
      deleteName: `“${p.h1 || p.title}”`,
      cells: [
        <span key="status" className="flex flex-wrap items-center gap-1.5">{state}{p.featured && <Badge tone="amber">Featured</Badge>}</span>,
        score,
        <span key="updated" className="text-xs text-muted">{formatDate(p.updated_at)}</span>,
      ],
      details: [
        { label: "Status", value: state },
        { label: "Search score", value: score },
        { label: "Featured", value: p.featured ? "Yes" : null },
        { label: "Address", value: `/${p.slug}` },
        { label: "Published", value: live && p.published_at ? formatDate(p.published_at) : null },
        { label: "Updated", value: formatDate(p.updated_at) },
      ],
      menu: live ? [{ label: "View on website", href: `/${p.slug}`, external: true, icon: <ExternalLink /> }] : undefined,
    };
  });

  return (
    <div>
      <PageTitle
        title="Blog posts"
        count={count ?? 0}
        description="Write, edit and publish posts for the blog."
        actions={<Button asChild size="sm" className="h-10"><Link href="/admin/blog/new"><Plus aria-hidden /> New post</Link></Button>}
      />
      <div className="mb-4">
        <SegmentedTabs label="Status" items={TABS.map(([v, l]) => ({ href: qs({ status: v || undefined, page: undefined }), label: l, count: counts[v] ?? 0, active: status === v }))} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <AdminFilterBar
          id="filters-blog"
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search posts</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Search by title or address" className="h-10 bg-white pl-9" />
            </label>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10">Apply</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 bg-white text-muted"><Link href={reset}><RotateCcw aria-hidden /> Reset</Link></Button>
            </>
          }
        >
          {status && <input type="hidden" name="status" value={status} />}
        </AdminFilterBar>
        <ResourceRows rows={rows} singular="Post" avatars={false} deletable={{ description: DELETE_TEXT.post, action: deleteBlogPost }}
          headers={[{ label: "Post" }, { label: "Status" }, { label: "SEO" }, { label: "Updated" }]}
          empty={<EmptyState icon={FileText} title={term || status ? "No posts match" : "No posts yet"} text={term || status ? "Try another search or tab." : "Write your first post."}
            action={term ? <Link href={reset} className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-700">Clear search</Link> : undefined} />} />
        <Pager page={page} pages={pages} total={count ?? 0} params={sp} base="/admin/blog" />
      </div>
    </div>
  );
}
