import Link from "next/link";
import { ExternalLink, FileText, Plus } from "lucide-react";
import type { ResourceRow } from "@/components/admin/resource-rows";
import { PutBackButton, SitePagesTable } from "@/components/admin/site-page-remove";
import { EmptyState, PageTitle, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { listSitePages, PAGE_MENU_LABELS, readSitePages, sitePageText, SITE_PAGES_KEY } from "@/modules/content/site-pages";

export const metadata = { title: "Company & policy pages" };

/** About Us, the policies and the pages added here, in the Blog posts list style, with the removed pages under them. */
export default async function SitePagesList() {
  await requireAdmin("content");
  const { data, error } = await serviceClient().from("settings").select("value").eq("key", SITE_PAGES_KEY).maybeSingle();
  if (error) throw new Error(`Could not load the pages: ${error.message}`);
  const saved = readSitePages(data?.value);
  const pages = listSitePages(saved);

  const rows: ResourceRow[] = pages.map((p) => {
    const when = p.updatedAt ? formatDate(p.updatedAt) : "Not changed yet";
    return {
      id: p.slug, href: `/admin/pages/${p.slug}`, titleText: p.text.name, title: p.text.name, sub: `/${p.slug}`,
      cells: [
        <span key="menu" className="text-sm text-ink/80">{PAGE_MENU_LABELS[p.menu]}</span>,
        <span key="heading" className="line-clamp-2 text-sm text-ink/80">{p.text.heading}</span>,
        <span key="changed" className="text-xs text-muted">{when}</span>,
      ],
      details: [
        { label: "Listed in", value: PAGE_MENU_LABELS[p.menu] },
        { label: "Name", value: p.text.name },
        { label: "Heading", value: p.text.heading },
        { label: "Address", value: `/${p.slug}` },
        { label: "Came with the site", value: p.builtIn ? "Yes" : "No, added here" },
        { label: "Changed", value: when },
      ],
      menu: [{ label: "View on website", href: `/${p.slug}`, external: true, icon: <ExternalLink /> }],
    };
  });
  const removed = saved.removed.map((slug) => ({ slug, name: sitePageText(slug, saved)!.name }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Company & policy pages"
        count={rows.length}
        description="The pages in the Company and Policies menus. Add a page, change any page, or remove one from the website."
        actions={<Button asChild size="sm" className="h-10"><Link href="/admin/pages/new"><Plus aria-hidden /> Add page</Link></Button>}
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <SitePagesTable rows={rows} pages={pages.map((p) => ({ slug: p.slug, name: p.text.name, builtIn: p.builtIn }))}
          headers={[{ label: "Page" }, { label: "Listed in" }, { label: "Heading" }, { label: "Changed" }]}
          empty={<EmptyState icon={FileText} title="No pages on the website" text="Add a page, or put back one of the removed pages." />} />
      </div>
      {removed.length > 0 && (
        <Panel title="Removed pages" description="These came with the site. Put one back and it shows again as it was, in its menu.">
          <ul className="divide-y divide-line">
            {removed.map((p) => (
              <li key={p.slug} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{p.name}</span>
                  <span className="block text-xs text-muted">/{p.slug}</span>
                </span>
                <PutBackButton slug={p.slug} name={p.name} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
