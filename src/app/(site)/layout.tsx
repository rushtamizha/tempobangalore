import { Navbar, TopBar } from "@/components/site/navbar";
import { MobileNav } from "@/components/site/mobile-nav";
import { SmoothScroll } from "@/components/site/smooth-scroll";
import { Footer } from "@/components/site/footer";
import { getFleet, getNavigation, getServices, getSettings } from "@/modules/content/queries";
import { heroFolderImages } from "@/lib/hero-images";
import { localBusinessJsonLd, JsonLd } from "@/modules/cms/seo";

/**
 * Header and footer background. Local photos go through the image optimiser (WebP/AVIF, 1920px wide) instead of
 * the raw file, which for the current PNG cuts about 2.4 MB from every inner page.
 */
function heroBackground(src: string) {
  return src.startsWith("/") && !src.endsWith(".svg") ? `/_next/image?url=${encodeURIComponent(src)}&w=1920&q=75` : encodeURI(src);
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
      <Footer site={site} links={nav.filter((l) => l.location !== "header")} services={services} />
      <MobileNav />
      <SmoothScroll />
      <JsonLd data={localBusinessJsonLd(site)} />
    </div>
  );
}
