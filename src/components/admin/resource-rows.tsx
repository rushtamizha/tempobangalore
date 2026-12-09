"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, FileText, MessageCircle, Phone, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ListDeleteDialog, type DeleteTarget } from "@/components/admin/list-delete";
import { Avatar, RowMenu, Sheet, SheetSection, SortHeader, type MenuItem } from "@/components/admin/list-ui";
import { lowerNoun } from "@/components/admin/ui";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/modules/crm/shared";
import type { Result } from "@/modules/crm/server/common";

export type ResourceRow = {
  id: string;
  href: string;
  /** Plain text of the first column, for the sheet title and the avatar. */
  titleText: string;
  title: ReactNode;
  /** A muted second line under the title, like the reference under a booking's guest. */
  sub?: ReactNode;
  /** A photo in place of the name avatar, e.g. a post's main image; null shows an empty placeholder. */
  thumb?: string | null;
  cells: ReactNode[];
  details: { label: string; value: ReactNode }[];
  /** A mobile number on the record, for Call and WhatsApp in the quick view. */
  phone?: string;
  /** More items for the row's ⋯ menu after Open, e.g. View on website. */
  menu?: MenuItem[];
  /** How the delete pop-up names the record ("Delete Tempo Traveller?"); "this …" when left out. */
  deleteName?: string;
};

/**
 * Delete from the list: what deleting does, the server action that deletes one record by id, and the
 * checkDeleteAction key to ask what else goes with it (left out when nothing does).
 */
export type ResourceDelete = { description: string; action: (id: string) => Promise<Result>; check?: string };
export type ResourceHeader = { label: string; href?: string; active?: boolean; ascending?: boolean };

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface ring-1 ring-line">
      {src ? <SmartImage src={src} alt="" fill sizes="56px" className="object-cover" /> : <FileText className="size-4 text-muted/60" aria-hidden />}
    </span>
  );
}

/**
 * Rows for admin lists, in the Bookings list style: a grey header with sort arrows, one card per record on
 * phones, a ⋯ menu per row and a quick-view sheet with the details and an Open button for the full record.
 */
export function ResourceRows({ rows, headers, singular, avatars, empty, deletable }: {
  rows: ResourceRow[]; headers: ResourceHeader[]; singular: string; avatars: boolean;
  /** Shown instead of the rows when there are none; pass an <EmptyState>. */
  empty: ReactNode;
  /** Adds Delete to each row's ⋯ menu and quick view, for people allowed to delete these records. */
  deletable?: ResourceDelete;
}) {
  const [open, setOpen] = useState<ResourceRow | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const cols = { gridTemplateColumns: `minmax(0,1.5fr) repeat(${Math.max(0, headers.length - 1)}, minmax(0,1fr)) 2.5rem` };
  const noun = lowerNoun(singular);
  const lead = (r: ResourceRow) => (r.thumb !== undefined ? <Thumb src={r.thumb} /> : avatars ? <Avatar name={r.titleText} /> : null);
  const remove = (r: ResourceRow) => {
    if (!deletable) return;
    setOpen(null);
    setDeleting({ id: r.id, name: r.deleteName ?? `this ${noun}`, description: deletable.description });
  };
  const menu = (r: ResourceRow): MenuItem[] => [
    { label: `Open ${noun}`, href: r.href, icon: <ExternalLink /> },
    ...(r.menu ?? []),
    ...(deletable ? [{ label: `Delete ${noun}`, tone: "danger" as const, onSelect: () => remove(r), icon: <Trash2 /> }] : []),
  ];

  if (!rows.length) return <>{empty}</>;

  return (
    <>
      {/* Phones: one card per record; tapping it opens the quick view. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              {lead(r)}
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.title}</button>
                {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                <dl className="mt-2 grid grid-cols-1 gap-1.5 text-sm">
                  {r.cells.map((c, i) => (
                    <div key={headers[i + 1]?.label ?? i} className="flex items-start justify-between gap-4">
                      <dt className="shrink-0 text-xs leading-5 text-muted">{headers[i + 1]?.label}</dt>
                      <dd className="min-w-0 text-right text-ink/85 [overflow-wrap:anywhere]">{c}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[720px]">
          <div className="grid items-center gap-x-4 rounded-lg bg-surface px-3 py-2.5 text-xs font-medium text-muted" style={cols}>
            {headers.map((h) => <SortHeader key={h.label} {...h} />)}
            <span />
          </div>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="relative grid items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface" style={cols}>
                <div className="flex min-w-0 items-center gap-3">
                  {lead(r)}
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.title}</button>
                    {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                  </div>
                </div>
                {r.cells.map((c, i) => <div key={i} className="min-w-0 truncate text-ink/85">{c}</div>)}
                <div className="relative z-10 flex justify-end">
                  <RowMenu items={menu(r)} label={`More for ${r.titleText}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open && deletable ? () => remove(open) : undefined} deleteLabel={`Delete this ${noun}`} onOpenChange={(o) => { if (!o) setOpen(null); }} title={open?.titleText ?? ""}
        subtitle={singular} header={open ? lead(open) : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.href}>Open {noun} <ArrowRight aria-hidden /></Link></Button>
            <Button variant="outline" onClick={() => setOpen(null)}>Close</Button>
          </>
        ) : undefined}>
        {open?.phone && (
          <div className="mb-5 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><a href={`tel:${open.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>
            <Button asChild variant="success" size="sm"><a href={whatsappLink(open.phone, `Hi ${open.titleText}, `)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>
          </div>
        )}
        {open?.menu?.some((m) => m.href) && (
          <div className="mb-5 flex flex-wrap gap-2">
            {open.menu.filter((m) => m.href).map((m) => (
              <Button key={m.label} asChild variant="outline" size="sm">
                <a href={m.href} target={m.external ? "_blank" : undefined} rel={m.external ? "noopener" : undefined}>{m.icon}{m.label}</a>
              </Button>
            ))}
          </div>
        )}
        {open && <SheetSection title="Details" rows={open.details} />}
      </Sheet>
      {deletable && <ListDeleteDialog target={deleting} noun={noun} check={deletable.check} action={deletable.action} onClose={() => setDeleting(null)} />}
    </>
  );
}
