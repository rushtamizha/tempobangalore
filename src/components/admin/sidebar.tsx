"use client";

import * as D from "@radix-ui/react-dialog";
import { ChevronDown, ExternalLink, LogOut, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/modules/auth/actions";
import { ADMIN_ICONS, FallbackIcon, type NavGroup } from "./nav";

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ nav, onNavigate }: { nav: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <nav aria-label="Admin" className="space-y-5">
      {nav.map(({ group, items }) => {
        const open = !closed[group] || items.some((i) => isActive(pathname, i.href));
        return (
          <div key={group}>
            <button
              type="button"
              onClick={() => setClosed((c) => ({ ...c, [group]: open }))}
              aria-expanded={open}
              className="flex w-full items-center justify-between px-3 pb-1.5 text-[11px] font-semibold tracking-[0.12em] text-white/40 uppercase hover:text-white/70"
            >
              {group}
              <ChevronDown className={cn("size-3.5 transition-transform", !open && "-rotate-90")} aria-hidden />
            </button>
            {open && (
              <ul className="space-y-0.5">
                {items.filter((item) => !item.hidden).map((item) => {
                  const Icon = ADMIN_ICONS[item.key] ?? FallbackIcon;
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors lg:min-h-0",
                          active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5 hover:text-white",
                        )}
                      >
                        {active && <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-brand-400" aria-hidden />}
                        <Icon className={cn("size-[18px] shrink-0", active ? "text-brand-300" : "text-white/45 group-hover:text-white/80")} aria-hidden />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5">
      <span className="relative size-9 shrink-0 overflow-hidden rounded-xl bg-[#1877f2]">
        <Image src="/images/logo.png" alt="" fill sizes="36px" className="scale-[1.9] object-cover" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-bold text-white">TTBooking.in</span>
        <span className="block text-[11px] font-medium text-white/45">Admin console</span>
      </span>
    </Link>
  );
}

export interface SidebarUser { email: string; name: string; role: string }

function Footer({ user }: { user: SidebarUser }) {
  return (
    <div className="border-t border-white/10 p-3">
      <Link href="/" target="_blank" className="mb-2 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] lg:min-h-0 font-medium text-white/65 hover:bg-white/5 hover:text-white">
        <ExternalLink className="size-[18px] text-white/45" aria-hidden /> View website
      </Link>
      <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-500/20 text-sm font-bold text-brand-200 uppercase">{(user.name || user.email)[0]}</span>
        <Link href="/admin/account" className="min-w-0 flex-1 rounded-md hover:opacity-90" title={`${user.email} · My account`}>
          <span className="block truncate text-[13px] font-semibold text-white">{user.name || user.email}</span>
          <span className="block text-[11px] text-white/45">{user.role} · My account</span>
        </Link>
        <form action={logoutAction}>
          <SubmitButton variant="ghost" size="sm" aria-label="Sign out" className="size-10 p-0 text-white/60 hover:bg-white/10 hover:text-white lg:size-8"><LogOut className="size-4" aria-hidden /></SubmitButton>
        </form>
      </div>
    </div>
  );
}

const panel = "flex h-full flex-col bg-[#0b1220] bg-[radial-gradient(30rem_20rem_at_0%_0%,rgb(59_130_246/0.14),transparent_70%)]";

export function Sidebar({ nav, user }: { nav: NavGroup[]; user: SidebarUser }) {
  return (
    <aside className={cn(panel, "sticky top-0 hidden h-dvh w-[264px] shrink-0 lg:flex")}>
      <div className="px-5 pt-5 pb-6"><Brand /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" data-lenis-prevent><NavList nav={nav} /></div>
      <Footer user={user} />
    </aside>
  );
}

export function MobileSidebar({ nav, user }: { nav: NavGroup[]; user: SidebarUser }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger className="grid size-10 place-items-center rounded-xl border border-line bg-white text-ink lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="dialog-overlay fixed inset-0 z-50 bg-ink/50 lg:hidden" />
        <D.Content className={cn(panel, "drawer-anim fixed inset-y-0 left-0 z-50 w-[min(84vw,300px)] lg:hidden")} aria-describedby={undefined}>
          <D.Title className="sr-only">Admin menu</D.Title>
          <div className="flex items-center justify-between px-5 pt-5 pb-6">
            <Brand />
            <D.Close className="grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10" aria-label="Close menu"><X className="size-5" /></D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" data-lenis-prevent><NavList nav={nav} onNavigate={() => setOpen(false)} /></div>
          <Footer user={user} />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
