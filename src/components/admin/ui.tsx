import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

type BadgeTone = NonNullable<ComponentProps<typeof Badge>["tone"]>;

/** A record's name for use mid-sentence ("New FAQ", "Delete this vendor?"): lower case, except short capital words like FAQ or SEO. */
export function lowerNoun(name: string) {
  return name.split(" ").map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
}

/*
 * Admin design primitives. Every admin screen is composed from these so spacing, type scale and
 * surfaces stay consistent: compact on phones, roomier from `sm` up.
 */

/** Page header: title, optional count/description and right-aligned actions (wrap below on phones). */
export function PageTitle({ title, description, count, actions }: { title: ReactNode; description?: ReactNode; count?: number; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4">
      <div className="min-w-0">
        <h1 className="flex items-baseline gap-2 text-xl font-semibold text-ink sm:gap-2.5 sm:text-2xl">
          {title}
          {count !== undefined && <span className="text-base font-normal text-muted tabular-nums sm:text-lg">{count.toLocaleString("en-IN")}</span>}
        </h1>
        {description && <p className="mt-0.5 text-xs text-muted sm:mt-1 sm:text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Header for one record (a booking, customer, vendor, post…), the same on every record page: a back link, the
 * title with its status badges, a one-line summary and the record's actions on the right (full width on phones).
 */
export function RecordHeader({ back, title, status, badges, subtitle, actions, mono }: {
  back: { href: string; label: string }; title: ReactNode;
  /** The record's main state, shown first with a dot, e.g. Confirmed or Active. */
  status?: { label: ReactNode; tone: BadgeTone };
  /** Extra badges after the status, e.g. Test or Settled. */
  badges?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; mono?: boolean;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <Link href={back.href} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">
          <ArrowLeft className="size-3.5" aria-hidden /> {back.label}
        </Link>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 sm:gap-2.5">
          <h1 className={cn("text-xl font-semibold text-balance text-ink sm:text-2xl", mono && "font-mono")}>{title}</h1>
          {status && <Badge tone={status.tone}><span className="size-1.5 rounded-full bg-current" aria-hidden />{status.label}</Badge>}
          {badges}
        </div>
        {subtitle && <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">{actions}</div>}
    </header>
  );
}

/** White surface for every admin card/panel. `tone` adds a faint tinted header for grouping. */
export function Panel({ title, description, action, children, className, bodyClassName, tone }: {
  title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
  tone?: "brand" | "amber" | "emerald";
}) {
  const head = tone ? { brand: "bg-brand-50/50", amber: "bg-amber-50/60", emerald: "bg-emerald-50/50" }[tone] : "";
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-line bg-white", className)}>
      {title && (
        <header className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5 sm:py-4", head)}>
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

/** A number plate or trip reference in mono on a small plate, the way it is painted on the vehicle. */
export function Plate({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-[4px] border border-line bg-white px-1.5 font-mono text-xs leading-5 text-ink tabular-nums", className)}>{children}</span>;
}

/** The empty list message, as on Bookings: an icon in a ring, a title, one line of help and an optional link. */
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center sm:py-12">
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line"><Icon className="size-5 text-muted" aria-hidden /></span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-xs text-muted">{text}</p>}
      {action}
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
        <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink/75">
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
