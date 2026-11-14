import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/utils";
import { getAllPublishedPaths, getFleet } from "@/modules/content/queries";
import { ATTACHED_PAGE_TYPES, pagePath } from "@/modules/cms/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pages, { categories, models }] = await Promise.all([getAllPublishedPaths(), getFleet()]);
  const statics = ["/", "/fleet", "/services", "/blog", "/contact", "/book"].map((p) => ({ url: absoluteUrl(p), changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.7 }));
  return [
    ...statics,
    ...categories.map((c) => ({ url: absoluteUrl(`/fleet/${c.slug}`), changeFrequency: "weekly" as const, priority: 0.9 })),
    ...models.filter((m) => m.availability !== "hidden").map((m) => ({ url: absoluteUrl(`/vehicles/${m.slug}`), priority: 0.8 })),
    // Only indexable published CMS pages; drafts are never visible through RLS.
    // Vehicle type and vehicle pages are already listed through /fleet and /vehicles.
    ...pages.filter((p) => p.robots_index && !ATTACHED_PAGE_TYPES.includes(p.type)).map((p) => ({ url: absoluteUrl(pagePath(p)), lastModified: p.updated_at, priority: p.type === "route" || p.type === "service" ? 0.8 : 0.6 })),
  ];
}
