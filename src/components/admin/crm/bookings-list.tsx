"use client";

import Link from "next/link";
import { ArrowRight, Copy, ExternalLink, MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import { Avatar, ListHead, RowMenu, Sheet, SheetSection } from "@/components/admin/list-ui";
import { statusTone } from "@/components/admin/status-tone";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { formatINR } from "@/lib/utils";
import { whatsappLink } from "@/modules/crm/shared";
import { ContactButtons, RowFlag } from "./list-bits";

export type BookingRow = {
  id: string; href: string; name: string; phone: string | null; reference: string; status: string; statusLabel: string;
  when: string; trip: string; model: string; reg: string | null; needsVehicle: boolean; price: number | null; late: boolean;
  received: string; receivedFull: string;
};

const COLS = "grid-cols-[minmax(0,1.35fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,0.75fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_6.5rem]";
const message = (r: BookingRow) => `Hi ${r.name}, about your booking ${r.reference}: `;

function Fare({ price }: { price: number | null }) {
  return price != null ? <span className="tabular-nums">{formatINR(price)}</span> : <span className="text-amber-700">Price not set</span>;
}

/** Bookings as rows; a row opens a quick view on the right, with a link to the full booking. */
export function BookingsList({ rows }: { rows: BookingRow[] }) {
  const [open, setOpen] = useState<BookingRow | null>(null);
  const [copied, setCopied] = useState(false);
  const menu = (r: BookingRow) => [
    { label: "Open booking", href: r.href, icon: <ExternalLink /> },
    ...(r.phone ? [
      { label: "Call", href: `tel:${r.phone.replace(/\s/g, "")}`, icon: <Phone /> },
      { label: "WhatsApp", href: whatsappLink(r.phone, message(r)), external: true, icon: <MessageCircle /> },
    ] : []),
    { label: "Copy reference", onSelect: () => navigator.clipboard?.writeText(r.reference).catch(() => {}), icon: <Copy /> },
  ];

  return (
    <>
      {/* Phones: one card per booking; tapping it opens the quick view. */}
      <ul className="divide-y divide-line/70 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="relative px-4 py-3.5 transition-colors hover:bg-surface/60">
            <div className="flex items-start gap-3">
              <Avatar name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setOpen(r)} className="min-w-0 truncate text-left text-sm font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                  <Badge tone={statusTone(r.status)}>{r.statusLabel}</Badge>
                </div>
                <span className="block font-mono text-xs text-muted">{r.reference}</span>
                <p className="mt-2 text-sm text-ink/85">{r.when}</p>
                {r.trip && <p className="truncate text-xs text-muted">{r.trip}</p>}
                {r.late && <RowFlag>Trip date passed</RowFlag>}
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm"><Fare price={r.price} /><span className="text-muted"> · {r.reg ?? r.model}</span></p>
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
            <span>Guest</span><span>Trip</span><span>Vehicle</span><span>Fare</span><span>Status</span><span>Received</span><span />
          </ListHead>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={`relative grid ${COLS} items-center gap-x-4 border-b border-line/60 px-3 py-3 text-sm transition-colors last:border-0 hover:bg-surface/50`}>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={r.name} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setOpen(r)} className="block max-w-full truncate text-left font-medium text-ink after:absolute after:inset-0">{r.name}</button>
                    <span className="block font-mono text-xs text-muted">{r.reference}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block text-ink/85">{r.when}</span>
                  {r.trip && <span className="block truncate text-xs text-muted" title={r.trip}>{r.trip}</span>}
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-ink/85">{r.model}</span>
                  <span className={`block text-xs ${r.reg ? "font-mono text-muted" : r.needsVehicle ? "text-amber-700" : "text-muted"}`}>{r.reg ?? (r.needsVehicle ? "Vehicle not assigned" : "No vehicle yet")}</span>
                </div>
                <div><Fare price={r.price} /></div>
                <div className="min-w-0"><Badge tone={statusTone(r.status)}>{r.statusLabel}</Badge>{r.late && <RowFlag>Trip date passed</RowFlag>}</div>
                <div className="text-xs text-muted" title={r.receivedFull}>{r.received}</div>
                <div className="relative z-10 flex items-center justify-end gap-1">
                  <ContactButtons name={r.name} phone={r.phone} message={message(r)} />
                  <RowMenu items={menu(r)} label={`More for ${r.reference}`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) { setOpen(null); setCopied(false); } }}
        title={open?.name ?? ""} header={open ? <Avatar name={open.name} size="lg" /> : undefined}
        subtitle={open ? <span className="flex flex-wrap items-center gap-2"><span className="font-mono">{open.reference}</span><Badge tone={statusTone(open.status)}>{open.statusLabel}</Badge></span> : undefined}
        footer={open ? (
          <>
            <Button asChild className="flex-1"><Link href={open.href}>Open booking <ArrowRight aria-hidden /></Link></Button>
            <Button variant="outline" onClick={() => setOpen(null)}>Close</Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              {open.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${open.phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>}
              {open.phone && <Button asChild variant="success" size="sm"><a href={whatsappLink(open.phone, message(open))} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>}
              <Button variant="ghost" size="sm" onClick={() => navigator.clipboard?.writeText(open.reference).then(() => setCopied(true)).catch(() => {})}>
                <Copy aria-hidden /> {copied ? "Copied" : "Copy reference"}
              </Button>
            </div>
            {open.late && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">The trip date has passed but the booking is still {open.statusLabel.toLowerCase()}. Update or cancel it.</p>}
            <SheetSection title="Trip" rows={[
              { label: "Pickup", value: open.when },
              { label: "Trip", value: open.trip },
            ]} />
            <SheetSection title="Vehicle and fare" rows={[
              { label: "Vehicle type", value: open.model },
              { label: "Vehicle", value: open.reg ? <span className="font-mono">{open.reg}</span> : <span className={open.needsVehicle ? "text-amber-700" : "text-muted"}>{open.needsVehicle ? "Not assigned" : "No vehicle yet"}</span> },
              { label: "Fare", value: <Fare price={open.price} /> },
            ]} />
            <SheetSection title="Guest" rows={[
              { label: "Name", value: open.name },
              { label: "Mobile", value: open.phone ? <span className="tabular-nums">{open.phone}</span> : null },
              { label: "Received", value: open.receivedFull },
            ]} />
          </>
        )}
      </Sheet>
    </>
  );
}
