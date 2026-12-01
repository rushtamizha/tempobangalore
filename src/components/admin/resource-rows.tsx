"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, Inbox, MessageCircle, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar, RowMenu, Sheet, SheetSection, SortHeader } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/modules/crm/shared";

export type ResourceRow = {
  id: string;
  href: string;
  /** Plain text of the first column, for the sheet title and the avatar. */
  titleText: string;
  title: ReactNode;
  cells: ReactNode[];
  details: { label: string; value: ReactNode }[];
  /** A mobile number on the record, for Call and WhatsApp in the quick view. */
  phone?: string;
};
export type ResourceHeader = { label: string; href?: string; active?: boolean; ascending?: boolean };

/**
 * Rows for the generic admin lists (customers, vehicles, drivers…): a grey header with sort arrows, and a
 * quick-view sheet with every field and an Open button for the full record.
 */
export function ResourceRows({ rows, headers, singular, avatars, empty }: {
  rows: ResourceRow[]; headers: ResourceHeader[]; singular: string; avatars: boolean; empty: ReactNode;
}) {
  const [open, setOpen] = useState<ResourceRow | null>(null);
  const cols = { gridTemplateColumns: `minmax(0,1.5fr) repeat(${Math.max(0, headers.length - 1)}, minmax(0,1fr)) 2.5rem` };
  const noun = singular.toLowerCase();

  if (!rows.length) {
    return (
      <div className="px-4 py-14 text-center">
        <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><Inbox className="size-5 text-muted" aria-hidden /></span>
        {empty}
      </div>
    );
  }

  return (
    <>
      {/* Phones: one card per record; tapping it opens the quick view. */}
      <ul className="divide-y divide-line/70 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface/60">
            <div className="flex items-start gap-3">
              {avatars && <Avatar name={r.titleText} />}
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.title}</button>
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
          <div className="grid items-center gap-x-4 rounded-lg bg-surface px-3 py-2.5 text-[11px] font-semibold tracking-wide text-muted uppercase" style={cols}>
            {headers.map((h) => <SortHeader key={h.label} {...h} />)}
            <span />
          </div>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="relative grid items-center gap-x-4 border-b border-line/60 px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface/50" style={cols}>
                <div className="flex min-w-0 items-center gap-3">
                  {avatars && <Avatar name={r.titleText} size="sm" />}
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left font-medium text-ink after:absolute after:inset-0">{r.title}</button>
                </div>
                {r.cells.map((c, i) => <div key={i} className="min-w-0 truncate text-ink/85">{c}</div>)}
                <div className="relative z-10 flex justify-end">
                  <RowMenu items={[{ label: `Open ${noun}`, href: r.href, icon: <ExternalLink /> }]} label={`More for ${r.titleText}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpen(null); }} title={open?.titleText ?? ""}
        subtitle={singular} header={open && avatars ? <Avatar name={open.titleText} size="lg" /> : undefined}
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
        {open && <SheetSection title="Details" rows={open.details} />}
      </Sheet>
    </>
  );
}
