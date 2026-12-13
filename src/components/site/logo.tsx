import Image from "next/image";
import Link from "next/link";
import { BRAND_BYLINE } from "@/lib/brand";
import type { SiteSettings } from "@/modules/content/types";
import { SmartImage } from "./smart-image";

const hover = "transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-110";

export function Logo({ site, light }: { site: SiteSettings; light?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="TTBooking.in home">
      {site.logoUrl ? (
        <SmartImage src={site.logoUrl} alt="" width={36} height={36} className={`size-9 rounded-xl ${hover}`} />
      ) : (
        // The source artwork is a 1080px presentation square (mark + caption); zoom in so only the mark shows.
        <span className={`relative size-9 shrink-0 overflow-hidden rounded-xl bg-[#1877f2] ${hover}`}>
          <Image src="/images/logo.png" alt="" fill unoptimized sizes="36px" priority className="scale-[1.9] object-cover" />
        </span>
      )}
      <span className="flex flex-col gap-1">
        <span className={`font-display text-[17px] leading-none font-bold ${light ? "text-white" : "text-ink"}`}>
          TT<span className="inline-block text-brand-500 transition-transform duration-300 ease-out group-hover:-translate-y-0.5">Booking</span>.in
        </span>
        <span className={`text-[11px] leading-none font-medium ${light ? "text-white/65" : "text-muted"}`}>{BRAND_BYLINE}</span>
      </span>
    </Link>
  );
}
