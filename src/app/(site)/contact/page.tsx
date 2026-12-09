import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { siteMetadata } from "@/modules/cms/seo";
import { addressLine } from "@/modules/content/placeholders";
import { getSettings } from "@/modules/content/queries";

export const revalidate = 3600;
export const metadata: Metadata = siteMetadata({
  title: "Contact Us for Tempo Traveller Bookings",
  description: "Call, WhatsApp or email TTBooking.in to book a Tempo Traveller or Force Urbania in Bangalore, or to change a booking you have made.",
  path: "/contact",
});

export default async function ContactPage() {
  const { site } = await getSettings();
  const a = site.address;
  const tel = site.phone.replace(/\s/g, "");
  return (
    <>
      <header className="page-hero">
        <div className="container-x pt-12 pb-4 sm:pt-16">
  <SectionHeading as="h1" eyebrow="Contact" title="Talk to our Bangalore team" subtitle="Get help choosing a vehicle, planning a route or changing a booking."  align="center" />
        </div>
      </header>
    <div className="container-x py-10 sm:py-14">
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        <a href={`tel:${tel}`} className="card p-6"><Phone className="mb-3 size-6 text-brand-500" aria-hidden /><p className="font-semibold">Call</p><p className="text-muted">{site.phone}</p></a>
        {site.whatsapp && <a href={`https://wa.me/${site.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="card p-6"><MessageCircle className="mb-3 size-6 text-brand-500" aria-hidden /><p className="font-semibold">WhatsApp</p><p className="text-muted">{site.whatsapp}</p></a>}
        <a href={`mailto:${site.email}`} className="card p-6"><Mail className="mb-3 size-6 text-brand-500" aria-hidden /><p className="font-semibold">Email</p><p className="break-all text-muted">{site.email}</p></a>
        <div className="card p-6"><Clock className="mb-3 size-6 text-brand-500" aria-hidden /><p className="font-semibold">Hours</p><p className="text-muted">{site.hours}</p></div>
        <address className="card p-6 not-italic md:col-span-2"><MapPin className="mb-3 size-6 text-brand-500" aria-hidden /><p className="font-semibold">{site.legalName}</p><p className="text-muted">{addressLine(a)}</p></address>
      </div>
      <div className="mt-10"><Button asChild size="lg"><Link href="/book">Start a booking request</Link></Button></div>
    </div>
    </>
  );
}
