import type { Metadata } from "next";
import { BlogCard } from "@/components/blog/blog-card";
import { BookingForm } from "@/components/booking/booking-form";
import { Breadcrumbs } from "@/components/cms/page-view";
import { absoluteUrl } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd, siteMetadata } from "@/modules/cms/seo";
import { getAirports, getPageLinks, getSettings } from "@/modules/content/queries";

export const revalidate = 3600;

const TITLE = "Group Travel Guides from Bangalore";
const DESCRIPTION = "Route guides, fare explainers and planning checklists for group trips from Bangalore by Tempo Traveller and Force Urbania.";

// With no guides published the page is only a heading, so it stays out of search until the first guide goes live.
export async function generateMetadata(): Promise<Metadata> {
  const posts = await getPageLinks(["blog"]);
  return siteMetadata({ title: TITLE, description: DESCRIPTION, path: "/blog", ...(posts.length ? {} : { robots: { index: false, follow: true } }) });
}

export default async function BlogIndex() {
  const [posts, airports, { booking }] = await Promise.all([getPageLinks(["blog"]), getAirports(), getSettings()]);
  const crumbs = [{ name: "Home", path: "/" }, { name: "Blogs", path: "/blog" }];

  return (
    <>
      <header className="page-hero">
        <div className="container-x pt-10 pb-12 sm:pt-14 sm:pb-16">
          <Breadcrumbs items={crumbs} />
          <h1 className="max-w-3xl text-3xl leading-tight font-extrabold sm:text-5xl">Group travel guides from Bangalore</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">Routes, fares and planning checklists for Tempo Traveller and Force Urbania trips.</p>
          <div className="mt-8"><BookingForm airports={airports} booking={booking} /></div>
        </div>
      </header>

      <div className="container-x py-10 sm:py-14">
        {posts.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p, i) => <BlogCard key={p.slug} post={p} priority={i < 3} />)}
          </div>
        ) : <p className="text-muted">New guides are coming soon.</p>}
      </div>

      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: TITLE,
          description: DESCRIPTION,
          url: absoluteUrl("/blog"),
          blogPost: posts.map((p) => ({
            "@type": "BlogPosting",
            headline: p.title,
            url: absoluteUrl(`/${p.slug}`),
            datePublished: p.published_at ?? undefined,
            image: p.hero_image_url ? absoluteUrl(p.hero_image_url) : undefined,
          })),
        }}
      />
    </>
  );
}
