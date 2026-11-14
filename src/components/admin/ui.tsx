import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Admin design primitives. Every admin screen is composed from these so spacing, type scale and
 * surfaces stay consistent: compact on phones, roomier from `sm` up.
 */

/** Page header: title, optional count/description and right-aligned actions (wrap below on phones). */
export function PageTitle({ title, description, count, actions }: { title: ReactNode; description?: ReactNode; count?: number; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-ink sm:gap-2.5 sm:text-2xl">
          {title}
          {count !== undefined && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line tabular-nums sm:text-xs">{count.toLocaleString("en-IN")}</span>}
        </h1>
        {description && <p className="mt-0.5 text-xs text-muted sm:mt-1 sm:text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** White surface for every admin card/panel. `tone` adds a faint tinted header for grouping. */
export function Panel({ title, description, action, children, className, bodyClassName, tone }: {
  title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
  tone?: "brand" | "amber" | "emerald";
}) {
  const head = tone ? { brand: "bg-brand-50/50", amber: "bg-amber-50/60", emerald: "bg-emerald-50/50" }[tone] : "";
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]", className)}>
      {title && (
        <header className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line/80 px-4 py-3 sm:px-5 sm:py-4", head)}>
          {/* The title keeps at least 10rem; on narrow screens the action wraps below it instead of squeezing it. */}
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="text-sm font-semibold text-ink sm:text-[15px]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="shrink-0 text-xs font-semibold text-brand-600 hover:text-brand-700">{children}</Link>;
}

const TONES = {
  brand: { chip: "bg-brand-50 text-brand-600 ring-brand-100", wash: "from-brand-50/70" },
  violet: { chip: "bg-violet-50 text-violet-600 ring-violet-100", wash: "from-violet-50/70" },
  amber: { chip: "bg-amber-50 text-amber-600 ring-amber-100", wash: "from-amber-50/80" },
  emerald: { chip: "bg-emerald-50 text-emerald-600 ring-emerald-100", wash: "from-emerald-50/70" },
} as const;
export type Tone = keyof typeof TONES;

/** KPI tile: tinted wash + icon chip. Two per row on phones with a tighter type scale. */
export function StatCard({ href, label, value, sub, icon: Icon, tone, alert }: {
  href: string; label: string; value: number; sub?: string; icon: LucideIcon; tone: Tone; alert?: boolean;
}) {
  const t = TONES[tone];
  return (
    <Link
      href={href}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-line/80 bg-gradient-to-br to-white to-60% p-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-16px_rgb(15_23_42/0.3)] sm:p-5",
        t.wash, alert && "border-amber-300",
      )}
    >
      <ArrowUpRight className="absolute top-3.5 right-3.5 size-4 text-muted/40 transition group-hover:text-ink" aria-hidden />
      {/* Phones: icon beside the numbers to keep the card short. From sm: icon on top. */}
      <div className="flex items-center gap-3 pr-6 sm:block sm:pr-0">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", t.chip)}><Icon className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1 sm:mt-4">
          <p className="truncate text-xs font-medium text-muted sm:text-sm">{label}</p>
          <p className="font-display text-2xl leading-tight font-bold tracking-tight text-ink tabular-nums sm:mt-1 sm:text-3xl">{value.toLocaleString("en-IN")}</p>
          {sub && <p className={cn("mt-0.5 truncate text-xs", alert ? "font-semibold text-amber-700" : "text-muted")}>{sub}</p>}
        </div>
      </div>
    </Link>
  );
}

export function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center sm:py-12">
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><Icon className="size-5 text-muted" aria-hidden /></span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-xs text-muted">{text}</p>}
    </div>
  );
}

/** Label + control + help/error, the one layout used by every admin form field. */
export function FormRow({ label, htmlFor, required, help, error, wide, children }: {
  label?: ReactNode; htmlFor?: string; required?: boolean; help?: ReactNode; error?: string; wide?: boolean; children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", wide && "md:col-span-2")}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-ink/85">
          {label}{required && <span className="text-brand-600"> *</span>}
        </label>
      )}
      {children}
      {help && !error && <p className="mt-1 text-xs text-muted">{help}</p>}
      {error && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}

/**
 * Save bar for page forms. It stays at the bottom of the screen while the form scrolls and settles at
 * the form's end. The buttons line up with the form; the backdrop (.action-bar::before in globals.css)
 * spans the whole content column at every width and clears the iPhone home indicator.
 */
export function ActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("action-bar", className)}>{children}</div>;
}

type SaveMessage = { ok: boolean; text: string } | null | undefined;

/** One-line save state for an ActionBar: an error first, then unsaved edits, then the last result. */
export function SaveStatus({ dirty, msg, isNew }: { dirty: boolean; msg?: SaveMessage; isNew?: boolean }) {
  const [tone, text] =
    msg && !msg.ok ? (["error", msg.text] as const)
    : dirty ? (["warn", "Unsaved changes"] as const)
    : msg?.ok ? (["ok", msg.text] as const)
    : isNew ? (["idle", "Not saved yet"] as const)
    : (["ok", "All changes saved"] as const);
  const color = { error: "text-red-600", warn: "text-amber-700", ok: "text-emerald-700", idle: "text-muted" }[tone];
  const dot = { error: "bg-red-500", warn: "bg-amber-500", ok: "bg-emerald-500", idle: "bg-line" }[tone];
  return (
    <span role="status" aria-live="polite" className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium sm:text-[13px]", color)}>
      <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden />
      <span className="line-clamp-2">{text}</span>
    </span>
  );
}

/** Scroll a field into view and focus it, e.g. the first field with an error after a failed save. */
export function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}
