import { absoluteUrl } from "@/lib/utils";
import { pagePath } from "@/modules/cms/seo";
import { getFleet, getPageLinks, getServices, getSettings } from "@/modules/content/queries";
import { getListedSitePages } from "@/modules/content/site-pages-server";

export const revalidate = 3600;

/**
 * /llms.txt: a plain map of the site for AI tools that read one. Google Search does not use it. Everything here comes
 * from the site's own data (settings, fleet, services and published guides), so it never says more than the site does.
 */
export async function GET() {
  const [{ site }, { categories, models }, services, links, own] = await Promise.all([getSettings(), getFleet(), getServices(), getPageLinks(), getListedSitePages()]);
  const item = (title: string, path: string, note?: string | null) => `- [${title}](${absoluteUrl(path)})${note ? `: ${note.replace(/\s+/g, " ").trim()}` : ""}`;
  const guides = links.filter((l) => l.type === "blog");
  // About Us, the policies and the pages added in the admin, by their saved name and Google description.
  const ownSlugs = new Set(own.map((p) => p.slug));
  const pages = links.filter((l) => l.type !== "blog" && !ownSlugs.has(l.slug) && !services.some((s) => s.link_href === pagePath(l)));
  const body = [
    `# ${site.name}`,
    "",
    `> ${site.tagline}. See the fleet and tariff at ${absoluteUrl("/fleet")}, book at ${absoluteUrl("/book")} and find contact details at ${absoluteUrl("/contact")}.`,
    "",
    "## Fleet",
    item("Fleet and tariff", "/fleet"),
    ...categories.map((c) => item(c.name, `/fleet/${c.slug}`, [c.seat_range, c.short_description].filter(Boolean).join(". "))),
    ...models.filter((m) => m.availability !== "hidden").map((m) => item(m.name, `/vehicles/${m.slug}`, `${m.seats} seats${m.is_ac ? ", AC" : ""}`)),
    "",
    "## Services",
    item("All services", "/services"),
    ...services.filter((s) => s.link_href?.startsWith("/")).map((s) => item(s.title, s.link_href!, s.description)),
    "",
    "## Company and policies",
    ...own.map((p) => item(p.text.name, `/${p.slug}`, p.text.seoDescription)),
    ...(pages.length ? ["", "## More pages", ...pages.map((p) => item(p.title, pagePath(p), p.excerpt))] : []),
    ...(guides.length ? ["", "## Guides", ...guides.map((g) => item(g.title, pagePath(g), g.excerpt))] : []),
    "",
    "## Contact",
    item("Contact", "/contact", site.hours ? `Open ${site.hours}` : null),
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
