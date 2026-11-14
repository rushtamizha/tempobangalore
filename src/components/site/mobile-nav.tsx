"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, Home, MessageCircle, Bus } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/fleet", label: "Fleet", icon: Bus, match: (p: string) => p.startsWith("/fleet") || p.startsWith("/vehicles") },
  { href: "/book", label: "Book", icon: CalendarCheck, match: (p: string) => p.startsWith("/book") },
  { href: "/contact", label: "Contact", icon: MessageCircle, match: (p: string) => p.startsWith("/contact") },
];

export function MobileNav() {
  const path = usePathname();
  return (
    <nav aria-label="App navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <ul className="grid grid-cols-4">
        {ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match(path);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold">
                <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active ? "bg-brand-500 text-white" : "text-muted")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className={active ? "text-brand-600" : "text-muted"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
