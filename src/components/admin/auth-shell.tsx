import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { AdminBrand } from "@/components/admin/brand";
import { TripTicket } from "@/components/admin/trip-ticket";
import { SmartImage } from "@/components/site/smart-image";
import { heroFolderImages } from "@/lib/hero-images";
import { cn } from "@/lib/utils";
import { getSettings } from "@/modules/content/queries";

function WebsiteLink({ onDark }: { onDark?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-1.5 rounded-md text-sm transition-colors", onDark ? "text-white/80 hover:text-white" : "text-muted hover:text-ink")}>
      View website <ArrowUpRight className="size-4" aria-hidden />
    </Link>
  );
}

/**
 * Admin sign-in layout (unslop pass, 2026-12-09). Desktop: the headline on the dark panel, the depot's vans below
 * it and one booking's trip ticket resting on the photo's lower edge, the form on white on the right. Phones: a band
 * of the same photo with the name on it, then the form. `admin-ui` gives the form the admin's own fields and buttons.
 */
export async function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  const { site } = await getSettings();
  const photo = heroFolderImages()[0] ?? site.heroImageUrl;
  const legal = `© ${new Date().getFullYear()} ${site.legalName} · Authorised access only`;
  return (
    <div className="admin-ui grid min-h-dvh grid-cols-1 bg-white lg:grid-cols-2">
      <aside className="relative isolate hidden flex-col overflow-hidden bg-[#0b1220] p-12 text-white lg:flex">
        <AdminBrand />
        <p className="mt-14 max-w-[34rem] font-display text-[34px] leading-[1.08] font-medium tracking-[-0.02em] text-balance xl:text-[40px]">Every booking, from enquiry to final payment</p>
        <p className="mt-4 max-w-[28rem] text-[15px] leading-6 text-white/65">Send quotations and invoices, assign vehicles and drivers, record vendor payments and update the website</p>
        {/* The depot: the vans fill the space between the words and the ticket, fading into the panel at both ends. */}
        <div className="relative -mx-12 mt-4 min-h-40 flex-1 [mask-image:linear-gradient(to_bottom,transparent,#000_22%,#000_70%,transparent)]">
          {photo && <SmartImage src={photo} alt="" fill priority sizes="(min-width: 1024px) 50vw, 0vw" className="object-cover object-[50%_62%]" />}
        </div>
        <div className="auth-rise relative -mt-20 [animation-delay:80ms]"><TripTicket /></div>
        <p className="mt-6 text-[13px] text-white/55">{legal}</p>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <div className="relative isolate h-44 shrink-0 overflow-hidden bg-[#0b1220] lg:hidden">
          {photo && <SmartImage src={photo} alt="" fill priority sizes="(min-width: 1024px) 0vw, 100vw" className="-z-10 object-cover object-[50%_70%]" />}
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(11_18_32/0.78),rgb(11_18_32/0.1)_64%)]" aria-hidden />
          <div className="flex items-center justify-between gap-4 px-6 pt-6"><AdminBrand /><WebsiteLink onDark /></div>
        </div>
        <div className="hidden justify-end px-10 pt-8 lg:flex"><WebsiteLink /></div>

        <div className="auth-rise m-auto w-full max-w-[25rem] px-6 py-10 sm:px-0 lg:py-12">
          <h1 className="text-[30px] leading-[1.15] font-medium tracking-[-0.01em] text-ink">{title}</h1>
          <p className="mt-2 text-[15px] text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-8 border-t border-line pt-6 text-[13px] leading-5 text-muted">{footer}</p>}
        </div>
        <p className="px-6 pb-6 text-xs text-muted lg:hidden">{legal}</p>
      </main>
    </div>
  );
}
