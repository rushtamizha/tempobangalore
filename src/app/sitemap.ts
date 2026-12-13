import type { MetadataRoute } from "next";
import { SITE_PAGES } from "@/components/info/registry";
import { absoluteUrl } from "@/lib/utils";
import { getAllPublishedPaths, getFleet } from "@/modules/content/queries";
import { ATTACHED_PAGE_TYPES, pagePath } from "@/modules/cms/seo";

export const revalidate = 3600;

/**
 * Every page that should appear in search, and nothing else: /book is left out because it is noindex.
 * Google ignores priority and change frequency, so they are not sent; lastModified is sent only where the real
 * date of the last change is known (CMS pages), never a made-up one.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pages, { categories, models }] = await Promise.all([getAllPublishedPaths(), getFleet()]);
  // The guide list is listed once there is a guide to read (it is noindex while empty).
  const hasGuides = pages.some((p) => p.type === "blog" && p.robots_index);
  // A page published in the admin at the same address takes the place of the built-in one and is listed further down.
  const builtIn = Object.keys(SITE_PAGES).map((slug) => `/${slug}`).filter((path) => !pages.some((p) => pagePath(p) === path));
  return [
    ...["/", "/fleet", "/services", ...(hasGuides ? ["/blog"] : []), "/contact", ...builtIn].map((p) => ({ url: absoluteUrl(p) })),
    ...categories.map((c) => ({ url: absoluteUrl(`/fleet/${c.slug}`) })),
    ...models.filter((m) => m.availability !== "hidden").map((m) => ({ url: absoluteUrl(`/vehicles/${m.slug}`) })),
    // Only indexable published CMS pages; drafts are never visible through RLS.
    // Vehicle type and vehicle pages are already listed through /fleet and /vehicles.
    ...pages.filter((p) => p.robots_index && !ATTACHED_PAGE_TYPES.includes(p.type)).map((p) => ({ url: absoluteUrl(pagePath(p)), lastModified: p.updated_at })),
  ];
}
