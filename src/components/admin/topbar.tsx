"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { MobileSidebar } from "./sidebar";
import type { NavGroup } from "./nav";

/** Sticky top bar: mobile menu, breadcrumb derived from the URL + nav labels, and quick links. */
export function Topbar({ nav, email }: { nav: NavGroup[]; email: string }) {
  const pathname = usePathname();
  const items = nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));
  const match = items.filter((i) => i.href !== "/admin" && pathname.startsWith(i.href)).sort((a, b) => b.href.length - a.href.length)[0]
    ?? items.find((i) => i.href === pathname);
  const rest = match ? pathname.slice(match.href.length).split("/").filter(Boolean) : [];
  const crumbs = [
    ...(match ? [{ label: match.group, href: undefined }, { label: match.label, href: rest.length ? match.href : undefined }] : [{ label: "Admin", href: undefined }]),
    ...rest.map((seg) => ({ label: seg === "new" ? "New" : seg.length > 16 ? "Details" : decodeURIComponent(seg), href: undefined })),
  ];

  // Phones hide the group name (e.g. "Fleet"); the first crumb left showing has no arrow before it.
  const phoneHidden = (i: number) => !crumbs[i]!.href && i < crumbs.length - 1;
  const firstOnPhone = crumbs.findIndex((_, i) => !phoneHidden(i));

  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-white/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <MobileSidebar nav={nav} email={email} />
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex items-center gap-1.5 text-sm">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className={cn("flex min-w-0 items-center gap-1.5", phoneHidden(i) && "max-sm:hidden")}>
                {i > 0 && <ChevronRight className={cn("size-3.5 shrink-0 text-muted/60", i === firstOnPhone && "max-sm:hidden")} aria-hidden />}
                {c.href ? (
                  <Link href={c.href} className="truncate text-muted hover:text-ink">{c.label}</Link>
                ) : (
                  <span className={i === crumbs.length - 1 ? "truncate font-semibold text-ink" : "truncate text-muted"} aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <Link href="/admin/bookings?status=pending_confirmation" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface hover:text-ink sm:inline-flex">Pending</Link>
        <Link href="/" target="_blank" className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-ink shadow-sm hover:bg-surface">
          <ExternalLink className="size-4 text-brand-500" aria-hidden /> <span className="hidden sm:inline">View site</span>
        </Link>
      </div>
    </header>
  );
}
