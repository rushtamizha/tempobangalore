import { Navbar, TopBar } from "@/components/site/navbar";
import { MobileNav } from "@/components/site/mobile-nav";
import { SmoothScroll } from "@/components/site/smooth-scroll";
import { Footer } from "@/components/site/footer";
import { getFleet, getNavigation, getServices, getSettings } from "@/modules/content/queries";
import { heroFolderImages } from "@/lib/hero-images";
import imageLoader from "@/lib/image-loader";
import { localBusinessJsonLd, JsonLd } from "@/modules/cms/seo";

/**
 * Inner-page header background. A Cloudinary photo is sized to 1920px by Cloudinary; a local photo is used as it
 * is, so keep files in public/images/hero/ web-sized (the current one is a 160 KB WebP).
 */
function heroBackground(src: string) {
  return encodeURI(imageLoader({ src, width: 1920 }));
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [{ site }, nav, fleet, services] = await Promise.all([getSettings(), getNavigation(), getFleet(), getServices()]);
  return (
    <div
      className="flex min-h-dvh flex-col pb-safe-nav"
      // Inner-page headers reuse the first hero photo (or the admin hero image) behind a dotted overlay.
      style={{ "--page-hero-image": `url("${heroBackground(heroFolderImages()[0] ?? site.heroImageUrl)}")` } as React.CSSProperties}
    >
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <TopBar site={site} />
      <Navbar site={site} links={nav.filter((l) => l.location === "header")} fleet={fleet} services={services} />
      <main id="main" className="flex-1">{children}</main>
      <Footer site={site} links={nav.filter((l) => l.location !== "header")} services={services} categories={fleet.categories} />
      <MobileNav />
      <SmoothScroll />
      <JsonLd data={localBusinessJsonLd(site)} />
    </div>
  );
}
