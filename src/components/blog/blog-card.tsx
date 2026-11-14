import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { formatDate } from "@/lib/utils";
import type { PageLink } from "@/modules/content/types";

/**
 * Blog post card for the blog index and "More guides". The title link covers the whole card.
 * `priority` loads the image eagerly; set it for cards visible on first paint (LCP).
 */
export function BlogCard({ post, headingLevel: H = "h2", priority = false }: { post: PageLink; headingLevel?: "h2" | "h3"; priority?: boolean }) {
  return (
    <SpotlightCard as="article" glowBorder className={`${vehicleCardSurface} flex h-full flex-col`}>
      <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-50 to-surface">
        {post.hero_image_url && (
          <SmartImage src={post.hero_image_url} alt="" fill priority={priority} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
        )}
        {post.featured && <span className="absolute top-3 left-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-ink shadow-sm">Featured</span>}
      </div>
      {/* Not positioned, so the title link's overlay spans the whole card. */}
      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        {post.published_at && <time dateTime={post.published_at} className="text-xs text-muted">{formatDate(post.published_at)}</time>}
        <H className="mt-1 text-lg leading-snug font-semibold text-ink">
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 after:z-[4]">{post.title}</Link>
        </H>
        {post.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{post.excerpt}</p>}
        <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-brand-600" aria-hidden>
          Read guide <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:rotate-45" />
        </span>
      </div>
    </SpotlightCard>
  );
}
