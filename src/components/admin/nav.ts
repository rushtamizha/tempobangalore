import {
  Activity, BadgeIndianRupee, BadgePercent, BellRing, Building2, Bus, CalendarCheck, CarFront, ChartColumn, ClipboardList, Coins, FilePen, FileText, Globe,
  Handshake, HelpCircle, IdCard, Images, Landmark, LayoutDashboard, ListTodo, Mail, MousePointerClick, Navigation,
  PenLine, Plane, Quote, Receipt, ScrollText, Settings, Shield, Tags, UserCog, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";
import { RESOURCES, resourcePerm } from "@/modules/admin/resources";
import { can, type Permission, type Role } from "@/modules/auth/permissions";

export const ADMIN_ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard, bookings: CalendarCheck, enquiries: ClipboardList, customers: Users,
  "fleet-units": CarFront, categories: Tags, vehicles: Bus, "vehicle-images": Images,
  airports: Building2, "airport-pricing": Plane, "route-pricing": Navigation,
  permits: Shield, discounts: BadgePercent, services: Wrench, faqs: HelpCircle,
  testimonials: Quote, partners: Globe, "email-logs": Mail, "audit-logs": ScrollText,
  settings: Settings, telegram: BellRing, blog: PenLine, pages: FileText,
  tasks: ListTodo, quotations: FilePen, invoices: Receipt, payments: Wallet, vendors: Handshake, drivers: IdCard,
  "vendor-payments": BadgeIndianRupee, reports: ChartColumn, staff: UserCog, billing: Landmark,
  "driver-payments": Coins, "our-vehicles": Bus, clicks: MousePointerClick,
};

const GROUPS = ["Operations", "Accounts", "Fleet", "Pricing", "Content", "Marketing", "System"] as const;
type Extra = NavItem & { perm?: Permission };
// Pages that aren't generic resources. Each carries the permission needed to open it.
const EXTRA: Record<string, Extra[]> = {
  Operations: [
    { key: "overview", href: "/admin", label: "Overview" },
    { key: "bookings", href: "/admin/bookings", label: "Bookings", perm: "crm" },
    { key: "quotations", href: "/admin/quotations", label: "Quotations", perm: "crm" },
    { key: "tasks", href: "/admin/tasks", label: "Tasks & follow-ups", perm: "crm" },
  ],
  Accounts: [
    { key: "invoices", href: "/admin/invoices", label: "Invoices", perm: "billing" },
    { key: "payments", href: "/admin/payments", label: "Payments", perm: "billing" },
    { key: "vendor-payments", href: "/admin/vendor-payments", label: "Vendor payments", perm: "vendors" },
    { key: "driver-payments", href: "/admin/driver-payments", label: "Driver payments", perm: "vendors" },
    { key: "reports", href: "/admin/reports", label: "Reports", perm: "finance" },
  ],
  Fleet: [{ key: "our-vehicles", href: "/admin/fleet", label: "Our vehicles", perm: "fleet" }],
  Content: [
    { key: "blog", href: "/admin/blog", label: "Blog posts", perm: "content" },
    { key: "pages", href: "/admin/pages", label: "Company & policy pages", perm: "content" },
  ],
  Marketing: [{ key: "clicks", href: "/admin/clicks", label: "Call & WhatsApp clicks", perm: "crm" }],
  System: [
    { key: "staff", href: "/admin/staff", label: "Staff", perm: "system" },
    { key: "billing", href: "/admin/billing", label: "Billing details", perm: "system" },
    { key: "settings", href: "/admin/settings", label: "Settings", perm: "system" },
    { key: "telegram", href: "/admin/telegram", label: "Telegram alerts", perm: "system" },
  ],
};

/** `hidden` items stay out of the sidebar but still name their pages in the breadcrumb. */
export interface NavItem { key: string; href: string; label: string; hidden?: boolean }
export interface NavGroup { group: string; items: NavItem[] }

// Kept out of the sidebar; the pages still work for links from other screens.
// - Enquiries are worked from the Overview steps and Bookings.
// - Invoices are made on each booking; Payments shows who has paid what. Profit is on each booking.
// - Our vehicles (/admin/fleet) edits a vehicle's details, photos, number plates and prices in one place,
//   so the separate lists for them stay out of the menu.
// - Route pricing and coupons aren't used; none of them is active.
// - Airports are opened from Airport prices, which has a button for them.
const HIDDEN_FROM_MENU = new Set([
  "enquiries", "invoices", "reports", "fleet-units", "vehicles", "vehicle-images", "route-pricing", "discounts", "airports",
]);

// Menu order within a group where it matters; other items keep their natural order after these.
const ORDER: Record<string, string[]> = {
  Accounts: ["payments", "vendors", "drivers", "vendor-payments", "driver-payments"],
  Fleet: ["our-vehicles", "categories", "airport-pricing", "permits"],
};

/** The menu for a role: only pages that role can open. */
export function adminNav(role: Role): NavGroup[] {
  return GROUPS.map((group) => {
    const items: NavItem[] = [
      ...(EXTRA[group] ?? []).filter((i) => !i.perm || can(role, i.perm)).map(({ key, href, label }) => ({ key, href, label, ...(HIDDEN_FROM_MENU.has(key) && { hidden: true }) })),
      ...RESOURCES.filter((r) => r.group === group && can(role, resourcePerm(r))).map((r) => ({ key: r.key, href: `/admin/${r.key}`, label: r.title, ...(HIDDEN_FROM_MENU.has(r.key) && { hidden: true }) })),
    ];
    const order = ORDER[group];
    if (order) items.sort((a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99));
    return { group, items };
  }).filter((g) => g.items.length);
}

export const FallbackIcon = Activity;
