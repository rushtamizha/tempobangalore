"use client";

import { useMemo, useState } from "react";
import { Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "@/components/admin/status-tone";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { ENQUIRY_STATUS_LABEL } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { Panel } from "../ui";

export interface FollowUpItem {
  id: string;
  name: string;
  phone: string;
  status: string;
  service: string;
  tripDate: string | null; // IST wall clock "YYYY-MM-DDTHH:mm"
  followUpAt: string | null; // ISO
  isTest: boolean;
}

const fmtTrip = (local: string) => new Date(`${local}:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const fmtDue = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Who the quotation is for: pick someone from the open follow-ups (their enquiry fills the form) or type the
 * customer in by hand. Choosing reloads the page with ?enquiry= or ?manual=1 so the form starts fresh.
 */
export function QuotationCustomerPicker({ items, selectedId, manual }: { items: FollowUpItem[]; selectedId: string | null; manual: boolean }) {
  const [mode, setMode] = useState<"followups" | "manual">(manual ? "manual" : "followups");
  const [changing, setChanging] = useState(false);
  const [q, setQ] = useState("");
  const { pending, replace } = useTransitionRouter();
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const now = Date.now();
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const digits = t.replace(/\D/g, "");
    return items.filter((i) => !t || i.name.toLowerCase().includes(t) || (digits.length >= 3 && i.phone.replace(/\D/g, "").includes(digits)));
  }, [items, q]);

  const pick = (id: string) => { setChanging(false); replace(`/admin/quotations/new?enquiry=${id}`); };
  const goManual = () => { setMode("manual"); if (selectedId || !manual) replace("/admin/quotations/new?manual=1"); };

  return (
    <Panel title="Who is this quotation for?" description="Pick a customer you're following up, or type the details yourself.">
      <div role="radiogroup" aria-label="Customer source" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 ring-1 ring-line/80 sm:max-w-md">
        {([["followups", "From follow-ups"], ["manual", "Enter manually"]] as const).map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={mode === value} disabled={pending}
            onClick={() => (value === "manual" ? goManual() : setMode("followups"))}
            className={cn("min-h-10 rounded-lg px-3 text-sm font-semibold transition", mode === value ? "bg-white text-ink ring-1 ring-line" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {mode === "manual" ? (
        <p className="text-sm text-muted">Type the customer and trip below. The customer is found by mobile number or added.</p>
      ) : selected && !changing ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-brand-50/50 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-brand-600 ring-1 ring-brand-100"><UserRound className="size-4" aria-hidden /></span>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-semibold">{selected.name} <span className="font-normal text-muted">· {selected.phone}</span></p>
            <p className="text-xs text-muted">{selected.service}{selected.tripDate ? ` · trip ${fmtTrip(selected.tripDate)}` : ""} · {ENQUIRY_STATUS_LABEL[selected.status] ?? selected.status}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setChanging(true)}>Change</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <label className="relative block">
            <span className="sr-only">Search follow-ups</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or mobile"
              className="h-11 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
          </label>
          {shown.length ? (
            <ul className="max-h-80 divide-y divide-line/70 overflow-y-auto rounded-xl border border-line/80">
              {shown.map((i) => {
                const overdue = i.followUpAt && new Date(i.followUpAt).getTime() < now;
                return (
                  <li key={i.id}>
                    <button type="button" disabled={pending} onClick={() => pick(i.id)}
                      className={cn("flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left transition hover:bg-surface/70 disabled:opacity-60", i.id === selectedId && "bg-brand-50/60")}>
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block text-sm font-semibold">{i.name} <span className="font-normal text-muted">· {i.phone}</span>{i.isTest && <Badge tone="amber" className="ml-2">Test</Badge>}</span>
                        <span className="block text-xs text-muted">{i.service}{i.tripDate ? ` · trip ${fmtTrip(i.tripDate)}` : ""}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs">
                        {i.followUpAt && <span className={overdue ? "font-medium text-amber-700" : "text-muted"}>{overdue ? "Overdue" : "Follow up"} {fmtDue(i.followUpAt)}</span>}
                        <Badge tone={statusTone(i.status)}>{ENQUIRY_STATUS_LABEL[i.status] ?? i.status}</Badge>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              {items.length ? "No follow-up matches that search." : "No open enquiries to follow up. Use Enter manually."}
            </p>
          )}
          {selected && changing && <Button size="sm" variant="ghost" onClick={() => setChanging(false)}>Keep {selected.name}</Button>}
        </div>
      )}
    </Panel>
  );
}
