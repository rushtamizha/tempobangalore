import Image from "next/image";
import Link from "next/link";
import { BRAND_BYLINE } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The admin's mark and name, shared by the sidebar and the sign-in page. White text for dark backgrounds,
 * `onLight` for white ones. Without `href` it is plain text, not a link.
 */
export function AdminBrand({ href, onLight }: { href?: string; onLight?: boolean }) {
  const body = (
    <>
      <span className="relative size-9 shrink-0 overflow-hidden rounded-xl bg-[#1877f2]">
        <Image src="/images/logo.png" alt="" fill unoptimized sizes="36px" className="scale-[1.9] object-cover" />
      </span>
      <span className="leading-tight">
        <span className={cn("block font-display text-[15px] font-semibold", onLight ? "text-ink" : "text-white")}>TTBooking.in</span>
        <span className={cn("block text-[11px] font-medium", onLight ? "text-muted" : "text-white/70")}>{BRAND_BYLINE} · Admin console</span>
      </span>
    </>
  );
  return href
    ? <Link href={href} className="flex items-center gap-2.5">{body}</Link>
    : <div className="flex items-center gap-2.5">{body}</div>;
}
