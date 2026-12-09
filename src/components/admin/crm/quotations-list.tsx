"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, Copy, ExternalLink, FileDown, MessageCircle, Pencil, Phone, RotateCcw, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection, type MenuItem } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { setQuotationStatusAction } from "@/modules/crm/actions/quotations";
import { rupees, whatsappLink } from "@/modules/crm/shared";
import { ContactButtons, RowFlag } from "./list-bits";
import { DeleteQuotationDialog } from "./quotation-form";
import { ShareMenu } from "./share-menu";
import { useCrmAction } from "./use-crm-form";

export type QuotationRow = {
  id: string; href: string; number: string | null; name: string; phone: string | null; email: string | null;
  status: string; statusLabel: string; test: boolean; service: string; model: string | null;
  route: string; travel: string | null; total: number; validUntil: string | null; validUntilFull: string | null; expired: boolean;
  bookingHref: string | null; enquiryHref: string | null; created: string; createdFull: string;
};

/** Customer, service, trip, total, valid until, status, actions. */
const COLS = "grid-cols-[minmax(0,1.35fr)_minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_6.5rem]";
const message = (r: QuotationRow) => `Hi ${r.name}, about your quotation${r.number ? ` ${r.number}` : ""}: `;

function Status({ r }: { r: QuotationRow }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={statusTone(r.status, "quotation")}>{r.statusLabel}</Badge>
      {r.test && <Badge tone="slate">Test</Badge>}
    </span>
  );
}

function Valid({ r }: { r: QuotationRow }) {
  if (!r.validUntil) return <span className="text-muted">Not set</span>;
  return <span className={r.expired ? "text-red-700" : "text-ink/85"}>{r.validUntil}</span>;
}

/** Quotations as rows; a row opens a quick view on the right with the PDF, sharing and a link to the full quotation. */
export function QuotationsList({ rows, canDeleteAccepted = false }: { rows: QuotationRow[]; canDeleteAccepted?: boolean }) {
  const [open, setOpen] = useState<QuotationRow | null>(null);
  const [deleting, setDeleting] = useState<QuotationRow | null>(null);
  const act = useCrmAction();
  const answer = (r: QuotationRow, status: "rejected" | "sent", done: string) => act.run(() => setQuotationStatusAction({ id: r.id, status }), done);
  const menu = (r: QuotationRow): MenuItem[] => [
    r.status === "accepted" ? { label: "Open quotation", href: r.href, icon: <ExternalLink /> } : { label: "Edit quotation", href: r.href, icon: <Pencil /> },
    { label: "Open PDF", href: `/api/admin/documents/quotation/${r.id}`, external: true, icon: <FileDown /> },
    ...(r.bookingHref ? [{ label: "Open booking", href: r.bookingHref, icon: <CalendarCheck /> }] : []),
    ...(r.phone ? [
      { label: "Call", href: `tel:${r.phone.replace(/\s/g, "")}`, icon: <Phone /> },
      { label: "WhatsApp", href: whatsappLink(r.phone, message(r)), external: true, icon: <MessageCircle /> },
    ] : []),
    ...(r.number ? [{ label: "Copy number", onSelect: () => navigator.clipboard?.writeText(r.number!).catch(() => {}), icon: <Copy /> }] : []),
    // The customer's answer, for quotations not tied to a booking (one sent from a booking follows the booking).
    ...(!r.bookingHref && (r.status === "draft" || r.status === "sent") ? [{ label: "Customer said no", onSelect: () => answer(r, "rejected", "Marked as rejected"), icon: <XCircle /> }] : []),
    ...(!r.bookingHref && (r.status === "rejected" || r.status === "expired") ? [{ label: "Reopen", onSelect: () => answer(r, "sent", "Reopened"), icon: <RotateCcw /> }] : []),
    ...(r.status !== "accepted" || canDeleteAccepted ? [{ label: "Delete quotation", tone: "danger" as const, onSelect: () => setDeleting(r), icon: <Trash2 /> }] : []),
  ];

  return (
    <>
      {act.msg && !act.msg.ok && <p role="alert" className="px-4 pt-3 text-sm text-red-700">{act.msg.text}</p>}
      {/* Phones: one card per quotation; tapping it opens the quick view. */}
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
                <span className="block font-mono text-xs text-muted">{r.number ?? "No number yet"}</span>
                <p className="mt-2 truncate text-sm text-ink/85">{r.service}{r.model ? ` · ${r.model}` : ""}</p>
                <p className="truncate text-xs text-muted">{[r.travel, r.route].filter(Boolean).join(" · ") || "Trip date not set"}</p>
                {r.expired && <RowFlag>Validity ended</RowFlag>}
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm">
                    <span className="font-medium tabular-nums">{rupees(r.total)}</span>
                    {r.validUntil && <><span className="text-xs text-muted"> · valid until </span><span className="text-xs"><Valid r={r} /></span></>}
                  </p>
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
            <span>Customer</span><span>Service</span><span>Trip</span><span className="text-right">Total</span><span>Valid until</span><span>Status</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block truncate font-mono text-xs text-muted">{r.number ?? "No number yet"}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-ink/85">{r.service}</span>
                  <span className="block truncate text-xs text-muted">{r.model ?? "Vehicle not chosen"}</span>
                </div>
                <div className="min-w-0">
                  <span className={r.travel ? "block text-ink/85" : "block text-muted"}>{r.travel ?? "Date not set"}</span>
                  {r.route && <span className="block truncate text-xs text-muted" title={r.route}>{r.route}</span>}
                </div>
                <div className="text-right font-medium text-ink tabular-nums">{rupees(r.total)}</div>
                <div className="min-w-0"><Valid r={r} />{r.expired && <RowFlag>Validity ended</RowFlag>}</div>
                <div className="min-w-0"><Status r={r} /></div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={message(r)} />
                  <RowMenu items={menu(r)} label={`More for ${r.number ?? r.name}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpen(null); }}
        onDelete={open && (open.status !== "accepted" || canDeleteAccepted) ? () => { setOpen(null); setDeleting(open); } : undefined} deleteLabel="Delete this quotation"
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{open.number ?? "No number yet"}</span><Status r={open} /></span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.href}>{open.status === "accepted" ? "Open quotation" : "Edit quotation"} <ArrowRight aria-hidden /></Link></Button>
            <Button variant="outline" onClick={() => setOpen(null)}>Close</Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-1.5">
              {open.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${open.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>}
              <ShareMenu type="quotation" id={open.id} className="contents" />
            </div>
            {open.expired && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">This quotation was valid until {open.validUntilFull}. Change the date on the quotation before you send it again.</p>}
            <SheetSection title="Price" rows={[
              { label: "Total", value: <span className="font-semibold tabular-nums">{rupees(open.total)}</span> },
              { label: "Valid until", value: <Valid r={open} /> },
            ]} />
            <SheetSection title="Trip" rows={[
              { label: "Service", value: open.service },
              { label: "Vehicle type", value: open.model ?? "Not chosen" },
              { label: "Travel date", value: open.travel ?? "Not set" },
              { label: "Route", value: open.route },
            ]} />
            <SheetSection title="Customer" rows={[
              { label: "Name", value: open.name },
              { label: "Mobile", value: open.phone ? <span className="tabular-nums">{open.phone}</span> : null },
              { label: "Email", value: open.email },
            ]} />
            <SheetSection title="Record" rows={[
              { label: "Created", value: open.createdFull },
              { label: "Booking", value: open.bookingHref ? <Link href={open.bookingHref} className="font-medium text-brand-700 hover:underline">Open booking</Link> : null },
              { label: "Enquiry", value: open.enquiryHref ? <Link href={open.enquiryHref} className="font-medium text-brand-700 hover:underline">Open enquiry</Link> : null },
            ]} />
          </>
        )}
      </Sheet>
      <DeleteQuotationDialog target={deleting ? { id: deleting.id, number: deleting.number, accepted: deleting.status === "accepted" } : null} onClose={() => setDeleting(null)}
        onDeleted={() => { if (open?.id === deleting?.id) setOpen(null); setDeleting(null); act.router.refresh(); }} />
    </>
  );
}
