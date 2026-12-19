import Link from "next/link";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { addressLine } from "@/modules/content/placeholders";
import { COMPANY_LINKS, POLICY_LINKS, type SiteLink } from "@/modules/content/site-links";
import type { Category, NavLink, Service, SiteSettings } from "@/modules/content/types";
import { DeveloperBadge } from "./developer-badge";
import { Logo } from "./logo";

type Column = { title: string; href?: string; links: { label: string; href: string }[] };

/**
 * The link columns: the vehicle types, the services, the company pages and the policies, always as they are today.
 * Saved links (navigation_links) to other pages follow under their own heading. Saved links to the fleet are left out,
 * because the Fleet column already lists every type that is on the site now.
 */
export function footerColumns(
  links: NavLink[], services: Service[], categories: Category[],
  /** The Company and Policies links, with the names saved in Admin → Content → Company & policy pages. */
  pageLinks: { company: SiteLink[]; policies: SiteLink[] } = { company: COMPANY_LINKS, policies: POLICY_LINKS },
): Column[] {
  const columns: Column[] = [
    { title: "Fleet", href: "/fleet", links: [...categories.map((c) => ({ label: c.name, href: `/fleet/${c.slug}` })), { label: "Full fleet & tariff", href: "/fleet" }] },
    { title: "Services", href: "/services", links: services.filter((s) => s.link_href?.startsWith("/")).map((s) => ({ label: s.title, href: s.link_href! })) },
    { title: "Company", links: [...pageLinks.company.map(({ label, href }) => ({ label, href })), { label: "Book online", href: "/book" }] },
    { title: "Policies", links: pageLinks.policies.map(({ label, href }) => ({ label, href })) },
  ].filter((c) => c.links.length);
  for (const l of links) {
    if (/^\/(fleet|vehicles)(\/|$)/.test(l.href) || columns.some((c) => c.links.some((x) => x.href === l.href))) continue;
    const title = l.location === "footer_legal" ? "Policies" : l.group_label ?? "Links";
    const column = columns.find((c) => c.title === title);
    if (column) column.links.push({ label: l.label, href: l.href });
    else columns.push({ title, links: [{ label: l.label, href: l.href }] });
  }
  return columns;
}

export function Footer({ site, links, services = [], categories = [], pageLinks }: {
  site: SiteSettings; links: NavLink[]; services?: Service[]; categories?: Category[]; pageLinks?: { company: SiteLink[]; policies: SiteLink[] };
}) {
  const a = site.address;
  const socials = Object.entries(site.socials).filter(([, v]) => v);
  return (
    <footer className="site-footer mt-10 text-white/80">
      <div className="container-x grid gap-x-8 gap-y-12 py-14 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:gap-x-16">
        <div className="space-y-8">
          <div className="space-y-4">
            <Logo site={site} light />
            <p className="max-w-sm text-sm text-white/60">{site.tagline}</p>
            {socials.length > 0 && (
              <ul className="flex gap-3 text-sm">
                {socials.map(([k, v]) => (
                  <li key={k}><a href={v} rel="noopener noreferrer" target="_blank" className="capitalize hover:text-white">{k}</a></li>
                ))}
              </ul>
            )}
          </div>
          {/* NAP — must match Google Business Profile exactly */}
          <address className="not-italic">
            <h2 className="mb-4 font-sans text-sm font-semibold text-white">Contact</h2>
            <ul className="max-w-sm space-y-3 text-sm">
              <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />
                <span><strong className="block text-white">{site.legalName}</strong>{addressLine(a)}</span></li>
              <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden /><a href={`tel:${site.phone.replace(/\s/g, "")}`} className="hover:text-white">{site.phone}</a></li>
              <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden /><a href={`mailto:${site.email}`} className="break-all hover:text-white">{site.email}</a></li>
              <li className="flex gap-2.5"><Clock className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />{site.hours}</li>
            </ul>
          </address>
        </div>
        {/* On phones each list runs along the line and wraps, so the footer isn't several screens long. */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 sm:gap-y-10 md:grid-cols-4">
          {footerColumns(links, services, categories, pageLinks).map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <h2 className="mb-2 font-sans text-sm font-semibold text-white sm:mb-4">{c.href ? <Link href={c.href} className="hover:text-white/80">{c.title}</Link> : c.title}</h2>
              <ul className="flex flex-wrap gap-x-5 text-sm sm:block sm:space-y-2.5">
                {c.links.map((l) => <li key={l.href}><Link href={l.href} className="inline-block py-1.5 hover:text-white sm:py-0">{l.label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-center gap-5 py-6 text-center text-xs text-white/60 sm:flex-row-reverse sm:justify-between sm:text-left">
          <DeveloperBadge />
          <p className="sm:mr-auto">© {new Date().getFullYear()} {site.legalName}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
