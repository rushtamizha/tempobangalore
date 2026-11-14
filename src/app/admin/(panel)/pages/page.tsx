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
import { blocksToHtml, scoreSeo, scoreTone } from "@/modules/cms/seo-score";

const TYPE_LABEL: Record<string, string> = {
  service: "Service", route: "Route", location: "Place", custom: "Other page", vehicle_category: "Vehicle type", vehicle: "Vehicle",
};
const TABS = [["", "All"], ["service", "Services"], ["route", "Routes"], ["location", "Places"], ["vehicle_category", "Vehicle types"], ["vehicle", "Vehicles"], ["custom", "Other"]] as const;

export default async function SeoPagesList({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const type = TABS.some(([v]) => v && v === sp.type) ? sp.type! : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const db = serviceClient();
  let q = db.from("pages")
    .select("id, slug, title, h1, type, status, hero_image_url, updated_at, category_id, model_id, intro, body, meta_title, meta_description, tags, sections:page_sections(kind, heading, is_enabled, data), faqs(question, answer)", { count: "exact" })
    .neq("type", "blog")
    .order("updated_at", { ascending: false });
  if (type) q = q.eq("type", type);
  const term = sp.q ? escapeSearch(sp.q) : "";
  if (term) q = q.or(`title.ilike.%${term}%,h1.ilike.%${term}%,slug.ilike.%${term}%`);
  const [{ data, count }, { data: cats }, { data: models }] = await Promise.all([
    q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db.from("vehicle_categories").select("id, slug"),
    db.from("vehicle_models").select("id, slug"),
  ]);
  const rows = data ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (o: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][])}`;
  // Vehicle type and vehicle pages show on the fleet and vehicle pages rather than at their own address.
  const address = (r: (typeof rows)[number]) =>
    r.type === "vehicle_category" ? `/fleet/${cats?.find((c) => c.id === r.category_id)?.slug ?? ""}`
    : r.type === "vehicle" ? `/vehicles/${models?.find((m) => m.id === r.model_id)?.slug ?? ""}`
    : `/${r.slug}`;

  return (
    <div>
      <PageTitle
        title="SEO pages"
        count={count ?? 0}
        description="Landing pages for your services, routes, places and vehicles."
        actions={<Button asChild size="sm" className="h-10 rounded-xl bg-ink hover:bg-ink/90"><Link href={type ? `/admin/pages/new?type=${type}` : "/admin/pages/new"}><Plus aria-hidden /> New page</Link></Button>}
      />
      <nav aria-label="Page type" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-line/80">
        {TABS.map(([v, l]) => (
          <Link key={v} href={qs({ type: v || undefined, page: undefined })} aria-current={type === v ? "page" : undefined}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${type === v ? "bg-ink text-white" : "text-muted hover:bg-surface hover:text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
        <AdminFilterBar
          id="filters-pages"
          search={
            <label className="relative sm:min-w-56 sm:flex-1">
              <span className="sr-only">Search pages</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Search by heading or address" className="h-10 rounded-xl bg-white pl-9" />
            </label>
          }
          actions={
            <>
              <FilterSubmitButton size="sm" className="h-10 rounded-xl">Search</FilterSubmitButton>
              <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted">
                <Link href={type ? `/admin/pages?type=${type}` : "/admin/pages"}><RotateCcw aria-hidden /> Reset</Link>
              </Button>
            </>
          }
        >
          {type && <input type="hidden" name="type" value={type} />}
        </AdminFilterBar>

        <ul className="divide-y divide-line/70">
          {rows.map((r) => {
            const live = r.status === "published";
            const href = address(r);
            const attached = r.type === "vehicle_category" || r.type === "vehicle";
            const seo = scoreSeo({
              keyword: r.tags?.[0] ?? "", heading: r.h1 || r.title, seoTitle: r.meta_title || r.h1 || r.title, description: r.meta_description || r.intro || "",
              slug: href.slice(1), intro: r.intro ?? "", html: `${attached ? "" : r.body ?? ""}${blocksToHtml(r.sections ?? [])}`,
              image: r.hero_image_url ?? "", faqs: r.faqs ?? [], minWords: 300,
            }).score;
            return (
              <li key={r.id} className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-50/40 sm:gap-4">
                <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface sm:h-16 sm:w-24">
                  {r.hero_image_url
                    ? <SmartImage src={r.hero_image_url} alt="" fill sizes="96px" className="object-cover" />
                    : <FileText className="absolute inset-0 m-auto size-5 text-muted/60" aria-hidden />}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/pages/${r.id}`} className="line-clamp-2 font-semibold text-ink after:absolute after:inset-0 hover:text-brand-700">{r.h1 || r.title}</Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <Badge tone="brand">{TYPE_LABEL[r.type] ?? r.type}</Badge>
                    {live ? <Badge tone="green">Published</Badge> : <Badge tone="slate">Draft</Badge>}
                    <Badge tone={scoreTone(seo).tone} className="tabular-nums">SEO {seo}</Badge>
                    <span>Updated {formatDate(r.updated_at)}</span>
                    <span className="hidden max-w-[16rem] truncate sm:inline">{href}</span>
                  </p>
                </div>
                {live && (
                  <a href={href} target="_blank" rel="noopener" aria-label={`View ${r.h1 || r.title} on the site`}
                    className="relative z-10 hidden shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50 sm:inline-flex">
                    View <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </li>
            );
          })}
          {!rows.length && (
            <li className="px-4 py-14 text-center">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><FileText className="size-5 text-muted" aria-hidden /></span>
              <p className="font-semibold text-ink">{term || type ? "No pages match" : "No pages yet"}</p>
              <p className="mt-1 text-sm text-muted">{term || type ? "Try another search or tab." : "Add a page for a service, route or place you cover."}</p>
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
