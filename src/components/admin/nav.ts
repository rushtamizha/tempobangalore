import {
  Activity, BadgePercent, Building2, Bus, CalendarCheck, CarFront, ClipboardList, FileText, Globe, HelpCircle, Home, Image,
  Images, LayoutDashboard, Link2, Mail, MapPinned, Megaphone, Navigation, Newspaper, PenLine, Plane, Quote, Route, ScrollText,
  Settings, Shield, Tags, Users, Wrench, type LucideIcon,
} from "lucide-react";
import { RESOURCES } from "@/modules/admin/resources";
import type { AdminIdentity } from "@/modules/auth/guard";

export const ADMIN_ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard, bookings: CalendarCheck, enquiries: ClipboardList, customers: Users,
  "fleet-units": CarFront, categories: Tags, vehicles: Bus, "vehicle-images": Images,
  "fare-rules": Route, "local-packages": MapPinned, airports: Building2, "airport-pricing": Plane, "route-pricing": Navigation,
  permits: Shield, discounts: BadgePercent, services: Wrench, pages: FileText, redirects: Link2, homepage: Home, faqs: HelpCircle,
  testimonials: Quote, partners: Globe, navigation: Newspaper, newsletter: Megaphone, "email-logs": Mail, "audit-logs": ScrollText,
  media: Image, settings: Settings, blog: PenLine,
};

const GROUPS = ["Operations", "Fleet", "Pricing", "Content", "SEO", "Marketing", "System"] as const;
const EXTRA: Record<string, NavItem[]> = {
  Operations: [{ key: "overview", href: "/admin", label: "Overview" }, { key: "bookings", href: "/admin/bookings", label: "Bookings" }],
  Content: [{ key: "blog", href: "/admin/blog", label: "Blog posts" }, { key: "media", href: "/admin/media", label: "Media Library" }],
  System: [{ key: "settings", href: "/admin/settings", label: "Settings" }],
};
const RANK = { editor: 1, admin: 2, owner: 3 };

export interface NavItem { key: string; href: string; label: string }
export interface NavGroup { group: string; items: NavItem[] }

export function adminNav(role: AdminIdentity["role"]): NavGroup[] {
  return GROUPS.map((group) => ({
    group,
    items: [
      ...(EXTRA[group] ?? []),
      ...RESOURCES.filter((r) => r.group === group && RANK[role] >= RANK[r.minRole ?? "editor"]).map((r) => ({ key: r.key, href: `/admin/${r.key}`, label: r.title })),
    ],
  })).filter((g) => g.items.length);
}

export const FallbackIcon = Activity;
