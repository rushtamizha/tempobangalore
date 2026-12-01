import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { CmsPageView } from "@/components/cms/page-view";
import { LegalFallback, LEGAL_FALLBACK } from "@/components/cms/legal-fallback";
import { ATTACHED_PAGE_TYPES, pageMetadata, siteMetadata } from "@/modules/cms/seo";
import { previewToken } from "@/modules/cms/preview";
import {
  getAirports, getAllPublishedPaths, getFleet, getPageLinks, getPreviewPage, getPricing, getPublishedPage, getRedirect, getSettings,
} from "@/modules/content/queries";

export const revalidate = 3600;
export const dynamicParams = true;

type Props = { params: Promise<{ slug: string[] }> };

export async function generateStaticParams() {
  const paths = await getAllPublishedPaths();
  return paths.filter((p) => p.type !== "blog" && !ATTACHED_PAGE_TYPES.includes(p.type)).map((p) => ({ slug: p.slug.split("/") }));
}

async function load(slugParts: string[]) {
  const slug = slugParts.join("/").toLowerCase();
  const token = await previewToken();
  if (token) {
    const p = await getPreviewPage(slug, token);
    if (p) return { page: p, preview: true };
  }
  const page = await getPublishedPage(slug);
  // Blog posts live under /blog; vehicle type and vehicle pages show on the fleet and vehicle pages.
  return page && page.type !== "blog" && !ATTACHED_PAGE_TYPES.includes(page.type) ? { page, preview: false } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug);
  if (r) return pageMetadata(r.page, { preview: r.preview });
  const fb = LEGAL_FALLBACK[slug.join("/")];
  return fb ? siteMetadata({ title: fb.title, description: fb.description, path: `/${slug.join("/")}` }) : {};
}

export default async function CmsCatchAll({ params }: Props) {
  const { slug } = await params;
  const r = await load(slug);
  if (!r) {
    const path = `/${slug.join("/")}`;
    const rd = await getRedirect(path);
    if (rd) (rd.permanent ? permanentRedirect : redirect)(rd.to_path);
    if (LEGAL_FALLBACK[slug.join("/")]) return <LegalFallback slug={slug.join("/")} />;
    notFound();
  }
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
