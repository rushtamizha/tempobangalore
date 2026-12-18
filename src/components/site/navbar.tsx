import Link from "next/link";
import { ArrowRight, CalendarCheck, ChevronDown, ChevronRight, Clock, FileText, Mail, Phone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANY_LINKS, POLICY_LINKS, type SiteLink } from "@/modules/content/site-links";
import type { Category, NavLink, Service, SiteSettings, VehicleModel } from "@/modules/content/types";
import { LINK_ICONS } from "./link-icons";
import { Logo } from "./logo";
import { MobileMenu, type MenuItem } from "./mobile-menu";
import { NavDropdownCloser } from "./nav-dropdown-closer";

const linkCls = "inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-ink/75 transition-colors hover:bg-surface hover:text-ink";

/** Dropdown row: light tint on hover with a tiny arrow sliding in on the right. */
const itemCls = "group/item flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:bg-brand-50";
function Hint() {
  return <ChevronRight className="size-3.5 shrink-0 -translate-x-1 text-brand-500 opacity-0 transition-all duration-200 group-hover/item:translate-x-0 group-hover/item:opacity-100 group-focus-visible/item:translate-x-0 group-focus-visible/item:opacity-100" aria-hidden />;
}

/** Hover/focus dropdown in pure CSS so the header stays a server component. */
function Dropdown({ label, href, children, wide, end }: { label: string; href: string; children: React.ReactNode; wide?: boolean; /** Opens towards the left, for the last menus on the bar. */ end?: boolean }) {
  return (
    // data-nav-dropdown: NavDropdownCloser adds data-closed after a click so the menu shuts while the pointer is still over it.
    <div className="group relative" data-nav-dropdown>
      <Link href={href} className={`${linkCls} group-hover:bg-surface group-hover:text-ink`} aria-haspopup="true">
        {label} <ChevronDown className="size-4 transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180 group-data-[closed]:rotate-0!" aria-hidden />
      </Link>
      <div className={`invisible absolute top-full ${end ? "right-0" : "left-1/2 -translate-x-1/2"} translate-y-1 pt-3 opacity-0 transition-all duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-data-[closed]:invisible! group-data-[closed]:opacity-0!`}>
        <div className={`rounded-2xl border border-line bg-white p-3 ${wide ? "w-[34rem]" : "w-80"}`}>{children}</div>
      </div>
    </div>
  );
}

/** A menu of the site's own pages, each with its icon and what it is about. */
function LinkList({ links }: { links: SiteLink[] }) {
  return (
    <ul className="space-y-1">
      {links.map(({ href, label, hint }) => {
        const Icon = LINK_ICONS[href] ?? FileText;
        return (
          <li key={href}>
            <Link href={href} className={`${itemCls} justify-start py-2.5`}>
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover/item:bg-white"><Icon className="size-[18px]" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink group-hover/item:text-brand-700">{label}</span>
                <span className="mt-0.5 block text-xs text-muted">{hint}</span>
              </span>
              <Hint />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Slim contact strip above the sticky header; scrolls away so only the main bar stays pinned. */
export function TopBar({ site }: { site: SiteSettings }) {
  return (
    <div className="bg-ink text-[13px] text-white/80">
      <div className="container-x flex h-9 items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <a href={`tel:${site.phone.replace(/\s/g, "")}`} className="flex items-center gap-1.5 whitespace-nowrap hover:text-white">
            <Phone className="size-3.5 text-amber-300" aria-hidden /> {site.phone}
          </a>
          <a href={`mailto:${site.email}`} className="flex min-w-0 items-center gap-1.5 hover:text-white">
            <Mail className="size-3.5 shrink-0 text-amber-300" aria-hidden /> <span className="truncate">{site.email}</span>
          </a>
        </div>
        <p className="hidden items-center gap-1.5 sm:flex"><Clock className="size-3.5 text-amber-300" aria-hidden /> {site.hours}</p>
      </div>
    </div>
  );
}

export function Navbar({ site, links, fleet, services, pageLinks = { company: COMPANY_LINKS, policies: POLICY_LINKS } }: {
  site: SiteSettings; links: NavLink[]; fleet: { categories: Category[]; models: VehicleModel[] }; services: Service[];
  /** The Company and Policies menus, with the names saved in Admin → Content → Company & policy pages. */
  pageLinks?: { company: SiteLink[]; policies: SiteLink[] };
}) {
  const cats = fleet.categories;
  // Vehicle types sit under Fleet, and the company pages and policies have menus of their own, so a saved link to any
  // of them isn't shown twice.
  const inMenus = new Set([...pageLinks.company, ...pageLinks.policies].map((l) => l.href));
  const top = links.filter((l) => !(cats.length && l.href.startsWith("/fleet/")) && !inMenus.has(l.href));
  const fleetIdx = top.findIndex((l) => l.href === "/fleet");

  const fleetMenu = (
    <Dropdown key="fleet" label={fleetIdx >= 0 ? top[fleetIdx]!.label : "Fleet"} href="/fleet" wide>
      <div className="grid grid-cols-2 gap-2">
        {cats.map((c) => (
          <div key={c.id} className="p-1">
            <Link href={`/fleet/${c.slug}`} className={`${itemCls} font-semibold text-ink`}>{c.name}<Hint /></Link>
            {c.seat_range && <p className="mt-0.5 flex items-center gap-1 px-3 text-xs text-muted"><Users className="size-3" aria-hidden />{c.seat_range}</p>}
            <ul className="mt-1.5 space-y-0.5">
              {fleet.models.filter((m) => m.category_id === c.id && m.availability !== "hidden").map((m) => (
                <li key={m.id}><Link href={`/vehicles/${m.slug}`} className={`${itemCls} text-sm text-ink/70`}>{m.name}<Hint /></Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Link href="/fleet" className="mt-2 flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700 hover:bg-brand-100">
        View full fleet & tariff <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Dropdown>
  );

  const servicesMenu = services.length > 0 && (
    <Dropdown key="services" label="Services" href="/services">
      <ul className="space-y-1">
        {services.map((s) => (
          <li key={s.id}>
            <Link href={s.link_href ?? "/services"} className={`${itemCls} py-2.5`}>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink group-hover/item:text-brand-700">{s.title}</span>
                {s.description && <span className="mt-0.5 line-clamp-1 text-xs text-muted">{s.description}</span>}
              </span>
              <Hint />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/services" className="mt-2 flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700 hover:bg-brand-100">
        View all services <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Dropdown>
  );

  const items: React.ReactNode[] = top.map((l, i) =>
    i === fleetIdx && cats.length ? fleetMenu : <Link key={l.id} href={l.href} className={linkCls}>{l.label}</Link>,
  );
  if (cats.length && fleetIdx < 0) items.splice(1, 0, fleetMenu);
  const after = Math.max(items.indexOf(fleetMenu), 0) + 1;
  if (servicesMenu) items.splice(after, 0, servicesMenu);
  // Each menu's name opens its first page. A page removed in the admin leaves its menu, and an empty Policies menu goes.
  const firstPolicy = pageLinks.policies[0]?.href;
  items.push(<Dropdown key="company" label="Company" href={pageLinks.company[0]!.href}><LinkList links={pageLinks.company} /></Dropdown>);
  if (firstPolicy) items.push(<Dropdown key="policies" label="Policies" href={firstPolicy} end><LinkList links={pageLinks.policies} /></Dropdown>);

  // The same links for the mobile drawer, with every dropdown as a group that opens in place.
  const fleetGroup: MenuItem | null = cats.length ? {
    label: fleetIdx >= 0 ? top[fleetIdx]!.label : "Fleet",
    href: "/fleet",
    items: [...cats.map((c) => ({ label: c.name, href: `/fleet/${c.slug}`, hint: c.seat_range ?? undefined })), { label: "Full fleet & tariff", href: "/fleet" }],
  } : null;
  const servicesGroup: MenuItem | null = services.length ? {
    label: "Services",
    href: "/services",
    items: [...services.map((s) => ({ label: s.title, href: s.link_href ?? "/services" })), { label: "All services", href: "/services" }],
  } : null;
  const menu: MenuItem[] = top.map((l, i) => (i === fleetIdx && fleetGroup ? fleetGroup : { label: l.label, href: l.href }));
  if (fleetGroup && fleetIdx < 0) menu.splice(1, 0, fleetGroup);
  if (servicesGroup) menu.splice(fleetGroup ? menu.indexOf(fleetGroup) + 1 : 1, 0, servicesGroup);
  menu.push({ label: "Company", href: pageLinks.company[0]!.href, items: pageLinks.company.map(({ label, href }) => ({ label, href })) });
  if (firstPolicy) menu.push({ label: "Policies", href: firstPolicy, items: pageLinks.policies.map(({ label, href }) => ({ label, href })) });

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="container-x flex h-16 items-center justify-between gap-6">
        <Logo site={site} />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">{items}</nav>
        <NavDropdownCloser />
        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="hidden md:inline-flex">
            <Link href="/book" className="group/book"><CalendarCheck className="size-4 transition-transform duration-300 group-hover/book:-rotate-12 group-hover/book:scale-110" aria-hidden /> Book now</Link>
          </Button>
          <a href={`tel:${site.phone.replace(/\s/g, "")}`} aria-label={`Call ${site.phone}`} className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-600 md:hidden">
            <Phone className="size-[18px]" />
          </a>
          <MobileMenu menu={menu} phone={site.phone} hours={site.hours} />
        </div>
      </div>
    </header>
  );
}
