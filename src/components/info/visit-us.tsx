import { Clock, Mail, MapPin, Navigation, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { addressLine } from "@/modules/content/placeholders";
import type { SiteSettings } from "@/modules/content/types";

/** Directions to the office in Google Maps: its exact spot when Settings has one, otherwise the address. */
const officeLink = (site: SiteSettings) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: site.geo ? `${site.geo.lat},${site.geo.lng}` : `${site.legalName}, ${addressLine(site.address)}` })}`;

/** The office: address, hours, phone and email, with directions. About and Contact both show it. */
export function VisitUs({ site, className }: { site: SiteSettings; className?: string }) {
  const rows = [
    { icon: Clock, label: "Hours", value: site.hours },
    { icon: Phone, label: "Phone", value: <a href={`tel:${site.phone.replace(/\s/g, "")}`} className="hover:text-brand-600">{site.phone}</a> },
    { icon: Mail, label: "Email", value: <a href={`mailto:${site.email}`} className="break-all hover:text-brand-600">{site.email}</a> },
  ];
  return (
    <div className={cn("flex flex-col rounded-3xl border border-line bg-white p-6 sm:p-8", className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600"><MapPin className="size-[22px]" aria-hidden /></span>
      <address className="mt-5 not-italic">
        <p className="font-display text-xl font-bold text-ink">{site.legalName}</p>
        <p className="mt-1.5 max-w-md leading-relaxed text-muted">{addressLine(site.address)}</p>
      </address>
      <dl className="mt-6 divide-y divide-line border-y border-line text-[15px]">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center justify-between gap-4 py-3">
            <dt className="flex items-center gap-2.5 text-muted"><Icon className="size-4" aria-hidden />{label}</dt>
            <dd className="min-w-0 text-right font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto pt-6">
        <Button asChild variant="outline" className="w-full sm:w-auto"><a href={officeLink(site)} target="_blank" rel="noopener noreferrer"><Navigation aria-hidden /> Get directions</a></Button>
      </div>
    </div>
  );
}
