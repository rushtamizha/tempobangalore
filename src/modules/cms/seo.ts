import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/utils";
import type { CmsPage, Faq, SiteSettings } from "@/modules/content/types";
import { createElement } from "react";

/** Render JSON-LD safely (escape "<" so content can never close the script tag). */
export function JsonLd({ data }: { data: unknown }) {
  return createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, "\\u003c") },
  });
}

export function localBusinessJsonLd(site: SiteSettings) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": absoluteUrl("/#business"),
    name: site.legalName,
    url: absoluteUrl("/"),
    telephone: site.phone,
    email: site.email,
    image: site.logoUrl || absoluteUrl("/images/hero.svg"),
    address: {
      "@type": "PostalAddress",
      streetAddress: site.address.street,
      addressLocality: site.address.locality,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    },
    ...(site.geo ? { geo: { "@type": "GeoCoordinates", latitude: site.geo.lat, longitude: site.geo.lng } } : {}),
    areaServed: "Bengaluru",
    // Only emit a rating if the admin entered a genuine, verified Google rating.
    ...(site.googleRating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: site.googleRating.value, reviewCount: site.googleRating.count } } : {}),
    sameAs: Object.values(site.socials).filter(Boolean),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  };
}

export function faqJsonLd(faqs: Faq[]) {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
}

/** BlogPosting for blog posts (all properties Google uses for article rich results), Service for every other page. */
export function serviceJsonLd(page: CmsPage, site: SiteSettings) {
  const url = absoluteUrl(pagePath(page));
  const image = page.og_image_url || page.hero_image_url;
  const common = {
    description: page.meta_description ?? page.excerpt ?? undefined,
    url,
    image: image ? absoluteUrl(image) : undefined, // structured data needs absolute URLs
  };
  if (page.type === "blog") {
    const org = { "@type": "Organization", name: site.name, url: absoluteUrl("/") };
    return {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: page.h1,
      ...common,
      datePublished: page.published_at ?? undefined,
      dateModified: page.updated_at,
      author: page.author_name && page.author_name !== site.name ? { "@type": "Person", name: page.author_name } : org,
      publisher: { ...org, logo: { "@type": "ImageObject", url: absoluteUrl(site.logoUrl || "/images/logo.png") } },
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      inLanguage: "en-IN",
      ...(page.tags.length ? { keywords: page.tags.join(", ") } : {}),
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: page.title,
    serviceType: "Vehicle rental with driver",
    areaServed: page.route_destination ?? "Bengaluru",
    provider: { "@id": absoluteUrl("/#business") },
    ...common,
  };
}

/** Page types that add content to a fleet or vehicle page instead of having an address of their own. */
export const ATTACHED_PAGE_TYPES: readonly string[] = ["vehicle_category", "vehicle"];

export function pagePath(p: Pick<CmsPage, "type" | "slug">) {
  return p.type === "blog" ? `/blog/${p.slug}` : `/${p.slug}`;
}

export function pageMetadata(page: CmsPage, opts: { preview?: boolean } = {}): Metadata {
  const title = page.meta_title || page.title;
  const description = page.meta_description || page.excerpt || undefined;
  const canonical = page.canonical_url || absoluteUrl(pagePath(page));
  const image = page.og_image_url || page.hero_image_url || undefined;
  const shared = { title, description, url: canonical, siteName: "TTBooking.in", locale: "en_IN", ...(image ? { images: [{ url: image, alt: page.h1 }] } : {}) };
  // Blog posts are Open Graph articles with their dates, author and tags.
  const openGraph: Metadata["openGraph"] = page.type === "blog"
    ? { ...shared, type: "article", publishedTime: page.published_at ?? undefined, modifiedTime: page.updated_at, authors: [page.author_name ?? "TTBooking.in"], tags: page.tags }
    : { ...shared, type: "website" };
  return {
    title: { absolute: title },
    description,
    ...(page.tags.length ? { keywords: page.tags } : {}),
    alternates: { canonical },
    robots: opts.preview ? { index: false, follow: false } : { index: page.robots_index, follow: page.robots_follow },
    openGraph,
    twitter: { card: image ? "summary_large_image" : "summary", title, description },
  };
}
