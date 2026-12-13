"use client";

import * as D from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarCheck, ChevronDown, Clock, Menu, Phone, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type MenuItem = { label: string; href: string; items?: { label: string; href: string; hint?: string }[] };

const row = "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-[15px] font-semibold text-ink transition-colors hover:bg-surface";
const activeRow = "bg-brand-50 text-brand-700 hover:bg-brand-50";
const subRow = "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-ink/80 transition-colors hover:bg-surface hover:text-ink";

/**
 * Mobile and tablet menu (below lg): a drawer from the right with the same links as the desktop nav.
 * Each dropdown of the desktop nav opens in place; the drawer closes as soon as a link is tapped.
 */
export function MobileMenu({ menu, phone, hours }: { menu: MenuItem[]; phone: string; hours: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  /** A group is current on its own page and on every page listed in it. */
  const inGroup = (m: MenuItem) => isActive(m.href) || Boolean(m.items?.some((s) => isActive(s.href)));
  const close = () => setOpen(false);

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger
        aria-label="Open menu"
        className="grid size-10 place-items-center rounded-full bg-surface text-ink ring-1 ring-line transition-colors hover:bg-brand-50 hover:text-brand-700 lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] lg:hidden" />
        <D.Content aria-describedby={undefined} className="menu-drawer-anim fixed inset-y-0 right-0 z-50 flex w-[min(86vw,22rem)] flex-col bg-white lg:hidden">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
            <D.Title className="font-display text-lg font-bold text-ink">Menu</D.Title>
            <D.Close aria-label="Close menu" className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink">
              <X className="size-5" aria-hidden />
            </D.Close>
          </div>

          <nav aria-label="Mobile" className="flex-1 overflow-y-auto overscroll-contain px-3 py-3" data-lenis-prevent>
            <ul className="space-y-1">
              {menu.map((m) =>
                m.items?.length ? (
                  <li key={m.label}>
                    <details className="group/d" open={inGroup(m) || undefined}>
                      <summary className={cn(row, "cursor-pointer list-none [&::-webkit-details-marker]:hidden", inGroup(m) && activeRow)}>
                        {m.label}
                        <ChevronDown className="size-4 text-muted transition-transform duration-200 group-open/d:rotate-180" aria-hidden />
                      </summary>
                      <ul className="mt-1 mb-2 ml-3 space-y-0.5 border-l border-line pl-2">
                        {m.items.map((s) => (
                          <li key={s.label + s.href}>
                            <Link href={s.href} onClick={close} aria-current={pathname === s.href ? "page" : undefined} className={cn(subRow, pathname === s.href && "font-semibold text-brand-700")}>
                              <span className="min-w-0">{s.label}</span>
                              {s.hint && <span className="shrink-0 text-xs text-muted">{s.hint}</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ) : (
                  <li key={m.href}>
                    <Link href={m.href} onClick={close} aria-current={isActive(m.href) ? "page" : undefined} className={cn(row, isActive(m.href) && activeRow)}>
                      {m.label}
                    </Link>
                  </li>
                ),
              )}
            </ul>
          </nav>

          <div className="shrink-0 space-y-2.5 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Link href="/book" onClick={close} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-500 text-sm font-semibold text-white transition-colors hover:bg-brand-600">
              <CalendarCheck className="size-4" aria-hidden /> Book now
            </Link>
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:bg-surface">
              <Phone className="size-4 text-brand-500" aria-hidden /> Call {phone}
            </a>
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><Clock className="size-3.5" aria-hidden /> {hours}</p>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
