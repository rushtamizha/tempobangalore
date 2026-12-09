"use client";

import * as D from "@radix-ui/react-dialog";
import * as P from "@radix-ui/react-popover";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, MoreVertical, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Shared pieces for admin lists, in the style of the reference panels: segmented tabs with counts,
 * name avatars, a "⋯" row menu, numbered pages and a right-hand quick-view sheet. Flat: borders, no shadows.
 */

/* ---------- Segmented tabs (All / Active / ...) ---------- */

export type TabItem = { href: string; label: string; count?: number; active: boolean };

export function SegmentedTabs({ items, label }: { items: TabItem[]; label: string }) {
  return (
    <nav aria-label={label} className="max-w-full overflow-x-auto">
      <div className="inline-flex gap-1 rounded-xl bg-white p-1 ring-1 ring-line">
        {items.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
            className={cn("flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
              t.active ? "bg-surface font-medium text-ink ring-1 ring-line" : "text-muted hover:bg-surface hover:text-ink")}>
            {t.label}
            {t.count !== undefined && (
              <span className={cn("min-w-5 rounded-md px-1.5 text-center text-xs tabular-nums", t.active ? "bg-white text-ink ring-1 ring-line" : t.count ? "bg-surface text-ink/70" : "text-muted/60")}>{t.count}</span>
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/* ---------- Avatar with initials ---------- */

/** Initials in a quiet grey circle: the name carries the meaning, so the circle stays neutral. */
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const clean = name.trim() || "?";
  const parts = clean.split(/\s+/);
  const initials = (parts.length > 1 ? parts[0]![0]! + parts[parts.length - 1]![0]! : clean.slice(0, 2)).toUpperCase();
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full bg-slate-100 font-medium text-slate-600 ring-1 ring-line",
      size === "sm" ? "size-8 text-[11px]" : size === "lg" ? "size-12 text-base" : "size-9 text-xs")}>
      {initials}
    </span>
  );
}

/* ---------- Column header with sort arrows ---------- */

export function SortHeader({ label, href, active, ascending, align = "left" }: { label: string; href?: string; active?: boolean; ascending?: boolean; align?: "left" | "right" }) {
  const Icon = active ? (ascending ? ArrowUp : ArrowDown) : ArrowUpDown;
  const body = <>{label}{href && <Icon className={cn("size-3", !active && "opacity-50")} aria-hidden />}</>;
  return href
    ? <Link href={href} className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink", align === "right" && "justify-end")}>{body}</Link>
    : <span className={cn("inline-flex items-center gap-1", align === "right" && "justify-end")}>{body}</span>;
}

/** The grey header row used above list rows. Pass the same grid template the rows use. */
export function ListHead({ cols, children }: { cols: string; children: ReactNode }) {
  return (
    <div aria-hidden className={cn("grid items-center gap-x-4 rounded-lg bg-surface px-3 py-2.5 text-xs font-medium text-muted", cols)}>
      {children}
    </div>
  );
}

/* ---------- "⋯" row menu ---------- */

export type MenuItem = { label: string; href?: string; external?: boolean; onSelect?: () => void; tone?: "danger"; icon?: ReactNode };

export function RowMenu({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Trigger aria-label={label} className="relative z-10 grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink data-[state=open]:bg-surface data-[state=open]:text-ink">
        <MoreVertical className="size-4" aria-hidden />
      </P.Trigger>
      <P.Portal>
        <P.Content align="end" sideOffset={6} className="popover-anim z-50 min-w-48 rounded-xl border border-line bg-white p-1.5 text-sm [box-shadow:var(--pop-shadow)]">
          {items.map((i) => {
            const cls = cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors [&_svg]:size-4",
              i.tone === "danger" ? "text-red-600 hover:bg-red-50" : "text-ink hover:bg-surface [&_svg]:text-muted");
            return i.href ? (
              <a key={i.label} href={i.href} target={i.external ? "_blank" : undefined} rel={i.external ? "noopener" : undefined} className={cls} onClick={() => setOpen(false)}>{i.icon}{i.label}</a>
            ) : (
              <button key={i.label} type="button" className={cls} onClick={() => { i.onSelect?.(); setOpen(false); }}>{i.icon}{i.label}</button>
            );
          })}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

/* ---------- Numbered pages ---------- */

function pageNumbers(page: number, pages: number): number[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i && n - sorted[i - 1]! > 1 ? [0, n] : [n]));
}

/** "Page 2 of 16" and numbered page links. `params` are the current query values; `page` is replaced. */
export function Pager({ page, pages, total, params, base }: { page: number; pages: number; total?: number; params: Record<string, string | undefined>; base: string }) {
  const href = (n: number) => `${base}?${new URLSearchParams(Object.entries({ ...params, page: n > 1 ? String(n) : undefined }).filter(([, v]) => v) as [string, string][])}`;
  const btn = "grid h-8 min-w-8 place-items-center rounded-lg border px-2 text-sm tabular-nums transition-colors";
  const Step = ({ to, label, children }: { to: number; label: string; children: ReactNode }) => (to < 1 || to > pages || to === page)
    ? <span aria-disabled="true" aria-label={label} className={cn(btn, "border-transparent text-muted/40")}>{children}</span>
    : <Link href={href(to)} aria-label={label} className={cn(btn, "border-transparent text-muted hover:bg-surface hover:text-ink")}>{children}</Link>;
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
      <span className="text-muted">Page {page} of {pages}{total !== undefined ? ` · ${total.toLocaleString("en-IN")} in all` : ""}</span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Step to={1} label="First page"><ChevronsLeft className="size-4" /></Step>
          <Step to={page - 1} label="Previous page"><ChevronLeft className="size-4" /></Step>
          {pageNumbers(page, pages).map((n, i) => n === 0
            ? <span key={`gap-${i}`} className={cn(btn, "border-line text-muted")}>…</span>
            : <Link key={n} href={href(n)} aria-current={n === page ? "page" : undefined}
                className={cn(btn, n === page ? "border-brand-600 bg-brand-50/60 font-medium text-brand-700" : "border-line text-ink/80 hover:border-ink/20 hover:bg-surface")}>{n}</Link>)}
          <Step to={page + 1} label="Next page"><ChevronRight className="size-4" /></Step>
          <Step to={pages} label="Last page"><ChevronsRight className="size-4" /></Step>
        </div>
      )}
    </nav>
  );
}

/* ---------- Right-hand quick-view sheet ---------- */

/**
 * `onDelete` puts a Delete button in the header, beside Close, in the same place on every list's panel.
 * `deleteLabel` names what goes, like "Delete this booking"; the button opens the usual confirm step.
 */
export function Sheet({ open, onOpenChange, title, subtitle, header, footer, onDelete, deleteLabel = "Delete", children }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; subtitle?: ReactNode; header?: ReactNode; footer?: ReactNode;
  onDelete?: () => void; deleteLabel?: string; children: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="dialog-overlay fixed inset-0 z-50 bg-ink/30" />
        <D.Content data-lenis-prevent aria-describedby={undefined}
          // Phones: a sheet from the bottom. From 640px wide: a panel on the right.
          className="drawer-right-anim fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full flex-col rounded-t-[var(--dlg-r)] border-t border-line bg-white [box-shadow:var(--pop-shadow)] focus:outline-none sm:inset-x-auto sm:top-0 sm:right-0 sm:max-h-none sm:max-w-[460px] sm:rounded-none sm:border-t-0 sm:border-l">
          <div className="flex items-start gap-3 border-b border-line px-5 py-4">
            {header}
            <div className="min-w-0 flex-1">
              <D.Title className="truncate text-base font-semibold text-ink">{title}</D.Title>
              {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onDelete && (
                <button type="button" onClick={onDelete} aria-label={deleteLabel} title={deleteLabel}
                  className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:bg-red-50 focus-visible:text-red-600">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
              <D.Close className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </D.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** A titled group of label / value rows inside a sheet. */
export function SheetSection({ title, rows }: { title: string; rows: { label: string; value: ReactNode }[] }) {
  const shown = rows.filter((r) => r.value !== null && r.value !== undefined && r.value !== "");
  if (!shown.length) return null;
  return (
    <section className="mb-5 last:mb-0">
      <h3 className="mb-2 text-xs font-medium text-muted">{title}</h3>
      <dl className="divide-y divide-line rounded-xl border border-line">
        {shown.map((r) => (
          <div key={r.label} className="flex items-start justify-between gap-4 px-3.5 py-2.5 text-sm">
            <dt className="shrink-0 text-muted">{r.label}</dt>
            <dd className="min-w-0 text-right text-ink [overflow-wrap:anywhere]">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
