import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { BlogPostView } from "@/components/blog/post-view";
import { CmsPageView } from "@/components/cms/page-view";
import { SitePage } from "@/components/info/site-page";
import { ATTACHED_PAGE_TYPES, pageMetadata, pagePath, siteMetadata } from "@/modules/cms/seo";
import { previewToken } from "@/modules/cms/preview";
import type { CmsPage } from "@/modules/content/types";
import { fillTokens, tokenValues } from "@/modules/content/page-blocks";
import { getSitePageView } from "@/modules/content/site-pages-server";
import { SITE_PAGE_SLUGS } from "@/modules/content/site-pages";
import {
  getAirports, getAllPublishedPaths, getFleet, getPageLinks, getPreviewPage, getPricing, getPublishedPage, getRedirect, getServices, getSettings,
} from "@/modules/content/queries";

export const revalidate = 3600;
export const dynamicParams = true;

type Props = { params: Promise<{ slug: string[] }> };

export async function generateStaticParams() {
  const paths = await getAllPublishedPaths();
  const published = paths.filter((p) => !ATTACHED_PAGE_TYPES.includes(p.type)).map((p) => p.slug);
  return [...new Set([...published, ...SITE_PAGE_SLUGS])].map((slug) => ({ slug: slug.split("/") }));
}

/**
 * A service page shows the photo set for that service under Admin → Services (its card on the home and Services
 * pages), so one upload covers all three. A photo saved on the page itself still wins.
 */
async function withServicePhoto(page: CmsPage): Promise<CmsPage> {
  if (page.type !== "service" || page.hero_image_url) return page;
  const photo = (await getServices()).find((s) => s.link_href === pagePath(page))?.image_url;
  return photo ? { ...page, hero_image_url: photo } : page;
}

async function load(slugParts: string[]) {
  const slug = slugParts.join("/").toLowerCase();
  const token = await previewToken();
  if (token) {
    const p = await getPreviewPage(slug, token);
    if (p) return { page: await withServicePhoto(p), preview: true };
  }
  const page = await getPublishedPage(slug);
  // Vehicle type and vehicle pages show on the fleet and vehicle pages, so they have no address of their own.
  return page && !ATTACHED_PAGE_TYPES.includes(page.type) ? { page: await withServicePhoto(page), preview: false } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug);
  if (r) return pageMetadata(r.page, { preview: r.preview });
  const path = slug.join("/").toLowerCase();
  // About Us, the policies and added pages: the title and description saved in Admin → Content → Company & policy pages.
  const view = await getSitePageView(path);
  if (!view) return {};
  const { site } = await getSettings();
  const plain = (s: string) => fillTokens(s, tokenValues(site), { links: false });
  return siteMetadata({ title: plain(view.text.seoTitle), description: plain(view.text.seoDescription), path: `/${path}` });
}

export default async function CmsCatchAll({ params }: Props) {
  const { slug } = await params;
  const r = await load(slug);
  if (!r) {
    const rd = await getRedirect(`/${slug.join("/")}`);
    if (rd) (rd.permanent ? permanentRedirect : redirect)(rd.to_path);
    const view = await getSitePageView(slug.join("/").toLowerCase());
    if (!view) notFound();
    return <SitePage view={view} />;
  }
  // Blog posts sit at the top level too, at /<slug>.
  if (r.page.type === "blog") return <BlogPostView page={r.page} preview={r.preview} />;
  const [{ site, booking }, airports, fleet, pricing, links] = await Promise.all([getSettings(), getAirports(), getFleet(), getPricing(), getPageLinks([r.page.type])]);
  const related = links.filter((l) => l.slug !== r.page.slug).slice(0, 8);
  return (
    <CmsPageView
      page={r.page}
      site={site}
      preview={r.preview}
      related={related}
      ctx={{ page: r.page, models: fleet.models, categories: fleet.categories, pricing, airports, booking }}
    />
  );
}
