import Link from "next/link";
import { ExternalLink, FileText, Plus, RotateCcw, Search } from "lucide-react";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { PageTitle } from "@/components/admin/ui";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import { escapeSearch, PAGE_SIZE } from "@/modules/admin/data";
import { requireAdmin } from "@/modules/auth/guard";
import { leadText, scoreSeo, scoreTone } from "@/modules/cms/seo-score";

const TABS = [["", "All"], ["published", "Published"], ["draft", "Drafts"]] as const;

export default async function BlogPostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = sp.status === "published" || sp.status === "draft" ? sp.status : "";
  const page = Math.max(1, Number(sp.page) || 1);

  let q = serviceClient().from("pages")
    .select("id, slug, title, h1, status, hero_image_url, featured, published_at, updated_at, meta_title, meta_description, tags, body, faqs(question, answer)", { count: "exact" })
    .eq("type", "blog")
    .order("updated_at", { ascending: false });
  if (status === "published") q = q.eq("status", "published");
  if (status === "draft") q = q.neq("status", "published");
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) q = q.or(`title.ilike.%${term}%,h1.ilike.%${term}%,slug.ilike.%${term}%`);
  const { data, count } = await q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const posts = data ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div>
      <PageTitle
        title="Blog posts"
        count={count ?? 0}
        description="Write, edit and publish posts for the blog."
        actions={<Button asChild size="sm" className="h-10 rounded-xl bg-ink hover:bg-ink/90"><Link href="/admin/blog/new"><Plus aria-hidden /> New post</Link></Button>}
      />
      <nav aria-label="Status" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-line/80">
        {TABS.map(([v, l]) => (
          <Link key={v} href={qs({ status: v || undefined, page: undefined })} aria-current={status === v ? "page" : undefined}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${status === v ? "bg-ink text-white" : "text-muted hover:bg-surface hover:text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
        <AdminFilterBar
          id="filters-blog"
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search posts</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Search by title or URL" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Search</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted">
                <Link href={status ? `/admin/blog?status=${status}` : "/admin/blog"}><RotateCcw aria-hidden /> Reset</Link>
              </Button>
            </>
          }
        >
          {status && <input type="hidden" name="status" value={status} />}
        </AdminFilterBar>

        <ul className="divide-y divide-line/70">
          {posts.map((p) => {
            const live = p.status === "published";
            const seo = scoreSeo({
              keyword: p.tags?.[0] ?? "", heading: p.h1 || p.title, seoTitle: p.meta_title || p.h1 || p.title, description: p.meta_description || leadText(p.body ?? ""),
              slug: p.slug, html: p.body ?? "", image: p.hero_image_url ?? "", faqs: p.faqs ?? [], minWords: 600,
            }).score;
            return (
              <li key={p.id} className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-50/40 sm:gap-4">
                <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface sm:h-16 sm:w-24">
                  {p.hero_image_url
                    ? <SmartImage src={p.hero_image_url} alt="" fill sizes="96px" className="object-cover" />
                    : <FileText className="absolute inset-0 m-auto size-5 text-muted/60" aria-hidden />}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/blog/${p.id}`} className="line-clamp-2 font-semibold text-ink after:absolute after:inset-0 hover:text-brand-700">{p.h1 || p.title}</Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    {live ? <Badge tone="green">Published</Badge> : <Badge tone="slate">Draft</Badge>}
                    <Badge tone={scoreTone(seo).tone} className="tabular-nums">SEO {seo}</Badge>
                    {p.featured && <Badge tone="amber">Featured</Badge>}
                    <span>Updated {formatDate(p.updated_at)}</span>
                    <span className="hidden truncate sm:inline">/blog/{p.slug}</span>
                  </p>
                </div>
                {live && (
                  <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" aria-label={`View ${p.h1 || p.title} on the site`}
                    className="relative z-10 hidden shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50 sm:inline-flex">
                    View <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </li>
            );
          })}
          {!posts.length && (
            <li className="px-4 py-14 text-center">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><FileText className="size-5 text-muted" aria-hidden /></span>
              <p className="font-semibold text-ink">{term || status ? "No posts match" : "No posts yet"}</p>
              <p className="mt-1 text-sm text-muted">{term || status ? "Try another search or tab." : "Write your first post to get started."}</p>
            </li>
          )}
        </ul>
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line/80 px-4 py-3 text-sm">
            <span className="text-muted">Page {page} of {pages}</span>
            <div className="flex gap-2">
              {page > 1 && <Button asChild variant="outline" size="sm"><Link href={qs({ page: String(page - 1) })}>Previous</Link></Button>}
              {page < pages && <Button asChild variant="outline" size="sm"><Link href={qs({ page: String(page + 1) })}>Next</Link></Button>}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
