import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/site/logo";
import { heroFolderImages } from "@/lib/hero-images";
import { getSettings } from "@/modules/content/queries";

/**
 * Split-screen admin auth layout: brand panel (left, desktop only) + a soft card with a grid glow (right).
 */
export async function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  const { site } = await getSettings();
  const photo = heroFolderImages()[0] ?? site.heroImageUrl;
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-[#f7f8fb] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel */}
      <aside className="relative isolate hidden overflow-hidden bg-brand-700 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="absolute inset-0 -z-10 bg-cover bg-center opacity-25 mix-blend-luminosity" style={{ backgroundImage: `url("${encodeURI(photo)}")` }} aria-hidden />
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-600/95 via-brand-700/90 to-[#1e1b8f]/95" aria-hidden />
        <svg className="absolute -right-24 -bottom-24 -z-10 size-[42rem] text-white/10" viewBox="0 0 400 400" fill="none" aria-hidden>
          {[60, 100, 140, 180, 220, 260].map((r) => <circle key={r} cx="400" cy="400" r={r * 1.4} stroke="currentColor" />)}
        </svg>
        <div className="auth-dots absolute inset-0 -z-10" aria-hidden />

        <Logo site={site} light />
        <div className="max-w-md">
          <span className="mb-6 grid size-14 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur"><ShieldCheck className="size-7" aria-hidden /></span>
          <h2 className="text-5xl leading-[1.05] font-extrabold xl:text-6xl">Hello,<br />admin <span aria-hidden>👋</span></h2>
          <p className="mt-6 text-lg text-white/80">Manage bookings, fleet, tariffs and every page of {site.name} from one secure place.</p>
        </div>
        <p className="text-sm text-white/60">© {new Date().getFullYear()} {site.legalName}. Authorised access only.</p>
      </aside>

      {/* Form side */}
      <main className="relative flex items-center justify-center p-4 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(ellipse_at_bottom,rgb(99_102_241/0.10),transparent_70%)]" aria-hidden />
        <div className="relative w-full max-w-[26rem] overflow-hidden rounded-[1.75rem] border border-white bg-white p-7 shadow-[0_24px_60px_-28px_rgb(30_27_143/0.35)] ring-1 ring-black/[0.04] sm:p-9">
          <div className="auth-grid pointer-events-none absolute inset-x-0 top-0 h-48" aria-hidden />
          <div className="relative text-center">
            <div className="mb-5 flex justify-center lg:hidden"><Logo site={site} /></div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-[2.1rem]">{title}</h1>
            <p className="mt-2 text-sm text-muted">{subtitle}</p>
          </div>
          <div className="relative mt-8">{children}</div>
          {footer && <div className="relative mt-6 text-center text-xs text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
