import Link from "next/link";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { addressLine } from "@/modules/content/placeholders";
import type { NavLink, Service, SiteSettings } from "@/modules/content/types";
import { Logo } from "./logo";

/** Column classes by column count: five or more drop to three columns at lg so the contact column never cramps. */
const GRID_COLS: Record<number, string> = { 4: "lg:grid-cols-4", 5: "lg:grid-cols-3 xl:grid-cols-5", 6: "lg:grid-cols-3 xl:grid-cols-6" };

export function Footer({ site, links, services = [] }: { site: SiteSettings; links: NavLink[]; services?: Service[] }) {
  const groups = new Map<string, NavLink[]>();
  for (const l of links.filter((x) => x.location === "footer")) {
    const g = l.group_label ?? "Links";
    groups.set(g, [...(groups.get(g) ?? []), l]);
  }
  // Sitewide links to each service landing page (internal linking for SEO).
  const serviceLinks = services.filter((s) => s.link_href?.startsWith("/"));
  const cols = 2 + groups.size + (serviceLinks.length ? 1 : 0);
  const legal = links.filter((l) => l.location === "footer_legal");
  const a = site.address;
  const socials = Object.entries(site.socials).filter(([, v]) => v);
  return (
    <footer className="site-footer mt-10 text-white/80">
      <div className={`container-x grid gap-10 py-14 sm:grid-cols-2 ${GRID_COLS[Math.min(Math.max(cols, 4), 6)]}`}>
        <div className="space-y-4">
          <Logo site={site} light />
          <p className="text-sm text-white/60">{site.tagline}</p>
          {socials.length > 0 && (
            <ul className="flex gap-3 text-sm">
              {socials.map(([k, v]) => (
                <li key={k}><a href={v} rel="noopener noreferrer" target="_blank" className="capitalize hover:text-white">{k}</a></li>
              ))}
            </ul>
          )}
        </div>
        {[...groups].map(([group, items]) => (
          <div key={group}>
            <h2 className="mb-4 font-sans text-sm font-semibold text-white">{group}</h2>
            <ul className="space-y-2.5 text-sm">
              {items.map((l) => <li key={l.id}><Link href={l.href} className="hover:text-white">{l.label}</Link></li>)}
            </ul>
          </div>
        ))}
        {serviceLinks.length > 0 && (
          <div>
            <h2 className="mb-4 font-sans text-sm font-semibold text-white"><Link href="/services" className="hover:text-white/80">Services</Link></h2>
            <ul className="space-y-2.5 text-sm">
              {serviceLinks.map((s) => <li key={s.id}><Link href={s.link_href!} className="hover:text-white">{s.title}</Link></li>)}
            </ul>
          </div>
        )}
        {/* NAP — must match Google Business Profile exactly */}
        <address className="not-italic">
          <h2 className="mb-4 font-sans text-sm font-semibold text-white">Contact</h2>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />
              <span><strong className="block text-white">{site.legalName}</strong>{addressLine(a)}</span></li>
            <li className="flex gap-2.5"><Phone className="size-4 shrink-0 text-brand-400" aria-hidden /><a href={`tel:${site.phone.replace(/\s/g, "")}`} className="hover:text-white">{site.phone}</a></li>
            <li className="flex gap-2.5"><Mail className="size-4 shrink-0 text-brand-400" aria-hidden /><a href={`mailto:${site.email}`} className="hover:text-white">{site.email}</a></li>
            <li className="flex gap-2.5"><Clock className="size-4 shrink-0 text-brand-400" aria-hidden />{site.hours}</li>
          </ul>
        </address>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-3 py-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {site.legalName}. All rights reserved.</p>
          <ul className="flex gap-4">{legal.map((l) => <li key={l.id}><Link href={l.href} className="hover:text-white">{l.label}</Link></li>)}</ul>
        </div>
      </div>
    </footer>
  );
}
