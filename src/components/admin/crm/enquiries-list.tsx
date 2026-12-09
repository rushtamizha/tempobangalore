"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, FileText, MessageCircle, Phone, Trash2 } from "lucide-react";
import { useState } from "react";
import { ListDeleteDialog, type DeleteTarget } from "@/components/admin/list-delete";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { deleteEnquiryAction } from "@/modules/crm/actions/enquiries";
import { DELETE_TEXT, whatsappLink } from "@/modules/crm/shared";
import { ContactButtons, RowFlag, SheetTrip, type TripRoute } from "./list-bits";

export type EnquiryRow = {
  id: string; href: string; name: string; phone?: string; status: string; statusLabel: string; test: boolean;
  trip: string; route: TripRoute | null; people: string | null; travel: string | null; follow: string | null; open: boolean; overdue: boolean;
  waiting: string | null; received: string; receivedFull: string;
};

const COLS = "grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_6.5rem]";
const message = (r: EnquiryRow) => `Hi ${r.name}, thank you for your enquiry. `;

function Follow({ r }: { r: EnquiryRow }) {
  return r.follow
    ? <span className={r.overdue ? "font-medium text-amber-700" : "text-ink/85"}>{r.follow}</span>
    : <span className="text-muted">{r.open ? "Not set" : "—"}</span>;
}

/**
 * Leads as rows; a row opens a quick view on the right with the next step and a link to the full enquiry. The owner
 * can delete.
 */
export function EnquiriesList({ rows, canDelete = false }: { rows: EnquiryRow[]; canDelete?: boolean }) {
  const [open, setOpen] = useState<EnquiryRow | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const remove = (r: EnquiryRow) => { setOpen(null); setDeleting({ id: r.id, name: `the lead from ${r.name}`, description: DELETE_TEXT.enquiry }); };
  const menu = (r: EnquiryRow): MenuItem[] => [
    { label: "Open enquiry", href: r.href, icon: <ExternalLink /> },
    ...(r.open ? [{ label: "Make quotation", href: `/admin/quotations/new?enquiry=${r.id}`, icon: <FileText /> }] : []),
    ...(r.phone ? [
      { label: "Call", href: `tel:${r.phone.replace(/\s/g, "")}`, icon: <Phone /> },
      { label: "WhatsApp", href: whatsappLink(r.phone, message(r)), external: true, icon: <MessageCircle /> },
    ] : []),
    ...(canDelete ? [{ label: "Delete lead", tone: "danger" as const, onSelect: () => remove(r), icon: <Trash2 /> }] : []),
  ];
  const Status = ({ r }: { r: EnquiryRow }) => (
    <div className="flex flex-wrap items-center gap-1.5"><Badge tone={statusTone(r.status)}>{r.statusLabel}</Badge>{r.test && <Badge tone="slate">Test</Badge>}</div>
  );

  return (
    <>
      {/* Phones: one card per enquiry; tapping it opens the quick view. */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <Status r={r} />
                </div>
                <span className="block text-xs text-muted tabular-nums">{r.phone}</span>
                <p className="mt-2 truncate text-sm text-ink/85">{r.trip}</p>
                <p className="text-xs text-muted">{r.travel ? `Travel ${r.travel}` : `Received ${r.received}`}</p>
                {r.waiting && <RowFlag tone="amber">{r.waiting}</RowFlag>}
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-xs"><span className="text-muted">Follow up </span><Follow r={r} /></p>
                  <ContactButtons name={r.name} phone={r.phone} message={message(r)} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablets and up: rows under a grey header; a row opens the quick view. */}
      <div className="hidden overflow-x-auto px-3 pt-3 pb-2 md:block">
        <div className="min-w-[1000px]">
          <ListHead cols={COLS}>
            <span>Guest</span><span>Trip</span><span>Travel date</span><span>Follow up</span><span>Status</span><span>Received</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block text-xs text-muted tabular-nums">{r.phone}</span>
                  </div>
                </div>
                <div className="min-w-0"><span className="block truncate text-ink/85" title={r.trip}>{r.trip}</span></div>
                <div className="text-ink/85">{r.travel ?? <span className="text-muted">—</span>}</div>
                <div className="min-w-0"><Follow r={r} />{r.overdue && <RowFlag tone="amber">Follow-up overdue</RowFlag>}</div>
                <div className="min-w-0"><Status r={r} />{r.waiting && <RowFlag tone="amber">{r.waiting}</RowFlag>}</div>
                <div className="text-xs text-muted" title={r.receivedFull}>{r.received}</div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={message(r)} />
                  <RowMenu items={menu(r)} label={`More for ${r.name}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onDelete={open && canDelete ? () => remove(open) : undefined} deleteLabel="Delete this lead" onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="tabular-nums">{open.phone}</span><Badge tone={statusTone(open.status)}>{open.statusLabel}</Badge>{open.test && <Badge tone="slate">Test</Badge>}</span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.href}>Open enquiry <ArrowRight aria-hidden /></Link></Button>
            {open.open && <Button asChild variant="secondary"><Link href={`/admin/quotations/new?enquiry=${open.id}`}>Make quotation</Link></Button>}
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              {open.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${open.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>}
              {open.phone && <Button asChild variant="success" size="sm"><a href={whatsappLink(open.phone, message(open))} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>}
            </div>
            {open.waiting && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">{open.waiting}. Call or WhatsApp them, then mark the enquiry as contacted.</p>}
            {open.overdue && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">The follow-up time has passed.</p>}
            {open.route ? (
              <SheetTrip route={open.route} rows={[{ label: "Travel date", value: open.travel ?? "Not given" }, { label: "People", value: open.people }]} />
            ) : (
              <SheetSection title="Trip" rows={[{ label: "Trip", value: open.trip }, { label: "Travel date", value: open.travel ?? "Not given" }]} />
            )}
            <SheetSection title="Follow-up" rows={[
              { label: "Next follow-up", value: <Follow r={open} /> },
              { label: "Stage", value: open.statusLabel },
              { label: "Received", value: open.receivedFull },
            ]} />
          </>
        )}
      </Sheet>
      {canDelete && <ListDeleteDialog target={deleting} noun="lead" check="enquiries" action={deleteEnquiryAction} onClose={() => setDeleting(null)} />}
    </>
  );
}
