"use client";

import * as P from "@radix-ui/react-popover";
import { Bus, CalendarPlus, ChevronRight, ClipboardList, ExternalLink, FilePlus2, FileText, IdCard, Plus, Search, Truck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { MobileSidebar, type SidebarUser } from "./sidebar";
import type { NavGroup } from "./nav";

/** Sticky top bar: mobile menu, breadcrumb derived from the URL + nav labels, and quick links. */
export function Topbar({ nav, user }: { nav: NavGroup[]; user: SidebarUser }) {
  const pathname = usePathname();
  const items = nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));
  const match = items.filter((i) => i.href !== "/admin" && pathname.startsWith(i.href)).sort((a, b) => b.href.length - a.href.length)[0]
    ?? items.find((i) => i.href === pathname);
  const rest = match ? pathname.slice(match.href.length).split("/").filter(Boolean) : [];
  const crumbs = [
    ...(match ? [{ label: match.group, href: undefined }, { label: match.label, href: rest.length ? match.href : undefined }] : [{ label: "Admin", href: undefined }]),
    ...rest.map((seg) => ({ label: seg === "new" ? "New" : seg.length > 16 ? "Details" : decodeURIComponent(seg), href: undefined })),
  ];

  const has = (href: string) => items.some((i) => i.href === href);
  const create = [
    has("/admin/enquiries") && { href: "/admin/enquiries/new", label: "New enquiry", icon: ClipboardList },
    has("/admin/bookings") && { href: "/admin/bookings/new", label: "New booking", icon: CalendarPlus },
    has("/admin/quotations") && { href: "/admin/quotations/new", label: "New quotation", icon: FileText },
    has("/admin/drivers") && { href: "/admin/drivers/new", label: "New driver", icon: IdCard },
    has("/admin/vendors") && { href: "/admin/vendors/new", label: "New vendor", icon: Truck },
    has("/admin/fleet") && { href: "/admin/fleet/new", label: "New vehicle", icon: Bus },
    has("/admin/blog") && { href: "/admin/blog/new", label: "New blog post", icon: FilePlus2 },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Plus }[];
  const [createOpen, setCreateOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  // "/" jumps to the search box, unless the user is already typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Phones hide the group name (e.g. "Fleet"); the first crumb left showing has no arrow before it.
  const phoneHidden = (i: number) => !crumbs[i]!.href && i < crumbs.length - 1;
  const firstOnPhone = crumbs.findIndex((_, i) => !phoneHidden(i));

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <MobileSidebar nav={nav} user={user} />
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
        {has("/admin/bookings") && (
          <form action="/admin/bookings" role="search" className="relative hidden w-full max-w-xs md:block xl:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input ref={search} name="q" aria-label="Search bookings" placeholder="Search bookings: name, phone, reference"
              className="h-10 w-full rounded-[var(--ctl-r)] border border-line bg-surface pr-9 pl-9 text-sm text-ink outline-none transition-colors placeholder:text-muted/80 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100" />
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-line bg-white px-1.5 text-[11px] leading-5 text-muted">/</kbd>
          </form>
        )}
        {create.length > 0 && (
          <P.Root open={createOpen} onOpenChange={setCreateOpen}>
            <P.Trigger aria-label="Create" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 data-[state=open]:bg-brand-700">
              <Plus className="size-5" aria-hidden />
            </P.Trigger>
            <P.Portal>
              <P.Content align="end" sideOffset={8} className="popover-anim z-50 w-56 rounded-xl border border-line bg-white p-1.5 text-sm [box-shadow:var(--pop-shadow)]">
                <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted">Create</p>
                {create.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} onClick={() => setCreateOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-ink transition-colors hover:bg-surface">
                    <Icon className="size-4 text-muted" aria-hidden />{label}
                  </Link>
                ))}
              </P.Content>
            </P.Portal>
          </P.Root>
        )}
        <Link href="/admin/bookings?status=pending_confirmation" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface hover:text-ink sm:inline-flex">Pending</Link>
        <Link href="/" target="_blank" className="inline-flex h-10 items-center gap-1.5 rounded-[var(--ctl-r)] border border-line bg-white px-3 text-sm font-medium text-ink transition-colors hover:bg-surface">
          <ExternalLink className="size-4 text-muted" aria-hidden /> <span className="hidden sm:inline">View site</span>
        </Link>
      </div>
    </header>
  );
}
