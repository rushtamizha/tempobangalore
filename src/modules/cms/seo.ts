import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/utils";
import { isPlaceholderPhone, isPlaceholderText } from "@/modules/content/placeholders";
import type { CmsPage, Faq, SiteSettings } from "@/modules/content/types";
import { createElement } from "react";

/** Render JSON-LD safely (escape "<" so content can never close the script tag). */
export function JsonLd({ data }: { data: unknown }) {
  return createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, "\\u003c") },
  });
}

/** The share picture used when a page has none of its own: the fleet parked in a row, 1200 × 630. */
export const DEFAULT_OG_IMAGE = { url: "/images/og-default.jpg", width: 1200, height: 630, alt: "Tempo Travellers and Force Urbanias parked in a row" };

/** WhatsApp, Facebook and X can't show an SVG drawing in a link preview, so those use the site's share photo instead. */
function sharePhoto(url: string | null | undefined) {
  return url && !/\.svg([?#]|$)/i.test(url) ? url : undefined;
}

/**
 * Title, description, canonical address and the Open Graph and X (Twitter) tags for a public page, in one place, so
 * every page shares the same tags. Pass `absoluteTitle` when the title already names the site. Titles past about
 * 60 characters get cut off in search results, so a long title is shown without the "| TTBooking.in" ending.
 */
export function siteMetadata(m: {
  title: string; description: string; path: string; image?: string | null; imageAlt?: string; absoluteTitle?: boolean; robots?: Metadata["robots"];
}): Metadata {
  const branded = `${m.title} | TTBooking.in`;
  const absolute = m.absoluteTitle || branded.length > 60;
  const shown = absolute ? m.title : branded;
  const image = sharePhoto(m.image);
  const images = image ? [{ url: image, alt: m.imageAlt ?? m.title }] : [DEFAULT_OG_IMAGE];
  return {
    title: absolute ? { absolute: m.title } : m.title,
    description: m.description,
    alternates: { canonical: m.path },
    openGraph: { type: "website", siteName: "TTBooking.in", locale: "en_IN", url: absoluteUrl(m.path), title: shown, description: m.description, images },
    twitter: { card: "summary_large_image", title: shown, description: m.description, images: images.map((i) => i.url) },
    ...(m.robots ? { robots: m.robots } : {}),
  };
}


const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** "Mon–Sun, 6:00 AM – 11:00 PM" as opening hours for search engines; anything written differently is left out. */
export function openingHours(text: string) {
  const m = text.trim().match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\s*[–-]\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) return undefined;
  const day = (d: string) => DAYS.findIndex((x) => x.toLowerCase().startsWith(d.toLowerCase()));
  const [a, b] = [day(m[1]!), day(m[2]!)];
  const days = a <= b ? DAYS.slice(a, b + 1) : [...DAYS.slice(a), ...DAYS.slice(0, b + 1)];
  const time = (h: string, min: string | undefined, half: string) => `${String((Number(h) % 12) + (half.toUpperCase() === "PM" ? 12 : 0)).padStart(2, "0")}:${min ?? "00"}`;
  return [{ "@type": "OpeningHoursSpecification", dayOfWeek: days, opens: time(m[3]!, m[4], m[5]!), closes: time(m[6]!, m[7], m[8]!) }];
}

/** The business itself, as a vehicle rental company (AutoRental, a kind of LocalBusiness), with only the details that are real. */
export function localBusinessJsonLd(site: SiteSettings) {
  const logo = absoluteUrl(site.logoUrl || "/images/logo-mark.png");
  const street = isPlaceholderText(site.address.street) ? undefined : site.address.street;
  const hours = openingHours(site.hours);
  return {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    "@id": absoluteUrl("/#business"),
    name: site.legalName,
    ...(site.tagline ? { description: site.tagline } : {}),
    url: absoluteUrl("/"),
    logo,
    image: [absoluteUrl(DEFAULT_OG_IMAGE.url), logo],
    ...(isPlaceholderPhone(site.phone) ? {} : { telephone: site.phone }),
    ...(site.email ? { email: site.email } : {}),
    address: {
      "@type": "PostalAddress",
      ...(street ? { streetAddress: street } : {}),
      addressLocality: site.address.locality,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    },
    ...(site.geo ? { geo: { "@type": "GeoCoordinates", latitude: site.geo.lat, longitude: site.geo.lng } } : {}),
    ...(hours ? { openingHoursSpecification: hours } : {}),
    areaServed: { "@type": "City", name: "Bengaluru" },
    // Only emit a rating if the admin entered a genuine, verified Google rating.
    ...(site.googleRating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: site.googleRating.value, reviewCount: site.googleRating.count } } : {}),
    sameAs: [...Object.values(site.socials), site.googleReviewsUrl].filter((v): v is string => Boolean(v)),
  };
}

/** The site as a whole, so search results can show "TTBooking.in" as the site name. */
export function websiteJsonLd(site: SiteSettings) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl("/#website"),
    name: site.name,
    url: absoluteUrl("/"),
    inLanguage: "en-IN",
    publisher: { "@id": absoluteUrl("/#business") },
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

/** Every page, blog posts included, sits at /<slug>. */
export function pagePath(p: Pick<CmsPage, "slug">) {
  return `/${p.slug}`;
}

export function pageMetadata(page: CmsPage, opts: { preview?: boolean } = {}): Metadata {
  const title = page.meta_title || page.title;
  const description = page.meta_description || page.excerpt || undefined;
  const canonical = page.canonical_url || absoluteUrl(pagePath(page));
  const image = sharePhoto(page.og_image_url) ?? sharePhoto(page.hero_image_url);
  const images = image ? [{ url: image, alt: page.h1 }] : [DEFAULT_OG_IMAGE];
  const shared = { title, description, url: canonical, siteName: "TTBooking.in", locale: "en_IN", images };
  // Blog posts are Open Graph articles with their dates, author and tags.
  const openGraph: Metadata["openGraph"] = page.type === "blog"
    ? { ...shared, type: "article", publishedTime: page.published_at ?? undefined, modifiedTime: page.updated_at, authors: [page.author_name ?? "TTBooking.in"], tags: page.tags }
    : { ...shared, type: "website" };
  return {
    title: { absolute: title },
    description,
    ...(page.tags?.length ? { keywords: page.tags } : {}),
    alternates: { canonical },
    robots: opts.preview ? { index: false, follow: false } : { index: page.robots_index, follow: page.robots_follow },
    openGraph,
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}
