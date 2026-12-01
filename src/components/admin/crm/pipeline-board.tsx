"use client";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { useState } from "react";
import { Avatar, Sheet, SheetSection } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { PipelineItem, PipelineStage } from "@/modules/crm/server/pipeline";
import { STAGE_NEXT, STAGE_PHASES } from "@/modules/crm/stages";
import { SheetContact } from "./list-bits";

const SHOW = 4;
const KIND = { enquiry: "Enquiry", quotation: "Quotation", booking: "Booking" } as const;
const PHASE_COLS: Record<number, string> = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4" };

/** A step's own button: add a new record where the work starts. */
const START: Record<number, { href: string; label: string }> = {
  0: { href: "/admin/enquiries/new", label: "Add enquiry" },
  2: { href: "/admin/quotations/new", label: "New quotation" },
  3: { href: "/admin/bookings/new", label: "New booking" },
};

/** The next action for an item, as a button label and where it goes. */
function nextAction(stage: number, it: PipelineItem): { href: string; label: string } {
  if (it.kind === "enquiry") {
    return stage === 0 ? { href: it.href, label: "Open to follow up" } : { href: `/admin/quotations/new?enquiry=${it.id}`, label: "Make quotation" };
  }
  if (it.kind === "quotation") return { href: it.href, label: stage === 2 ? "Finish and send" : "Open quotation" };
  const step = STAGE_NEXT[stage];
  if (step?.tab) return { href: `${it.href}?tab=${step.tab}`, label: step.action ?? "Open booking" };
  return { href: it.href, label: stage === 3 ? "Confirm the booking" : stage === 8 ? "Start the trip" : stage === 9 ? "Complete the trip" : "Open booking" };
}

/**
 * The 13-step workflow on the overview: four phases, one section per step, each listing what is waiting there.
 * An item opens a quick view with its next action, so work moves one step at a time.
 */
export function PipelineBoard({ stages }: { stages: PipelineStage[] }) {
  const [open, setOpen] = useState<{ stage: number; item: PipelineItem } | null>(null);
  const [all, setAll] = useState<Set<number>>(new Set());
  const total = stages.reduce((n, s) => n + s.items.length, 0);
  const next = open ? nextAction(open.stage, open.item) : null;

  return (
    <section aria-labelledby="flow-h" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="flow-h" className="text-base font-semibold text-ink">Work in progress</h2>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">{total ? `${total} open: every enquiry, quotation and booking at the step it has reached.` : "Nothing open right now."}</p>
        </div>
        <Button asChild size="sm" variant="outline" className="h-10 rounded-xl bg-white"><Link href="/admin/enquiries/new"><Plus aria-hidden /> Add enquiry</Link></Button>
      </div>

      {/* Jump to a step. */}
      <nav aria-label="Steps" className="-mx-1 overflow-x-auto px-1">
        <ol className="flex gap-1.5">
          {stages.map((s) => (
            <li key={s.index}>
              <a href={`#step-${s.index + 1}`} className={cn("flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors",
                s.items.length ? "border-brand-200 bg-brand-50/60 font-medium text-brand-800 hover:bg-brand-50" : "border-line bg-white text-muted hover:bg-surface")}>
                <span className="tabular-nums">{s.index + 1}.</span>{s.title}
                <span className={cn("rounded px-1 tabular-nums", s.items.length ? "bg-white text-brand-700" : "text-muted/70")}>{s.items.length}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {STAGE_PHASES.map((phase) => {
        const count = phase.steps.reduce<number>((n, i) => n + (stages[i]?.items.length ?? 0), 0);
        return (
          <div key={phase.name} className="overflow-hidden rounded-2xl border border-line/80 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-line/80 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-semibold text-ink">{phase.name}</h3>
              <span className="text-xs text-muted tabular-nums">{count ? `${count} open` : "Nothing open"}</span>
            </div>
            <div className={cn("grid grid-cols-1 gap-px bg-line/70", PHASE_COLS[phase.steps.length])}>
              {phase.steps.map((i) => {
                const s = stages[i];
                if (!s) return null;
                const shown = all.has(i) ? s.items : s.items.slice(0, SHOW);
                const start = START[i];
                return (
                  <section key={i} id={`step-${i + 1}`} aria-labelledby={`step-${i + 1}-h`} className="flex min-w-0 scroll-mt-24 flex-col bg-white p-3.5 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h4 id={`step-${i + 1}-h`} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-semibold text-muted tabular-nums">{i + 1}</span>
                        <span className="min-w-0">{s.title}</span>
                      </h4>
                      <span className={cn("shrink-0 rounded-md px-1.5 text-xs font-semibold tabular-nums", s.items.length ? "bg-brand-50 text-brand-700" : "text-muted/70")}>{s.items.length}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">{STAGE_NEXT[i]?.text}</p>
                    <div className="mt-3 flex-1">
                      {shown.length ? (
                        <ul className="space-y-2">
                          {shown.map((it) => (
                            <li key={`${it.kind}-${it.id}`}>
                              <button type="button" onClick={() => setOpen({ stage: i, item: it })}
                                className="w-full rounded-xl border border-line/80 px-3 py-2.5 text-left transition-colors hover:border-ink/20 hover:bg-surface/50">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="min-w-0 truncate text-sm font-medium text-ink">{it.name}</span>
                                  {it.test && <Badge tone="slate" className="shrink-0">Test</Badge>}
                                </span>
                                <span className="block truncate text-xs text-muted">{[it.ref, it.when].filter(Boolean).join(" · ") || it.line || KIND[it.kind]}</span>
                                {it.note && <span className={cn("mt-1 block truncate text-xs font-medium", it.warn ? "text-amber-700" : "text-ink/75")}>{it.note}</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="rounded-xl border border-dashed border-line px-3 py-3.5 text-center text-xs text-muted">Nothing at this step</p>}
                      {s.items.length > SHOW && (
                        <button type="button" onClick={() => setAll((x) => { const n = new Set(x); if (n.has(i)) n.delete(i); else n.add(i); return n; })}
                          className="mt-2 text-xs font-medium text-brand-600 hover:text-brand-700">
                          {all.has(i) ? "Show fewer" : `Show all ${s.items.length}`}
                        </button>
                      )}
                    </div>
                    {start && (
                      <Link href={start.href} className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-brand-600 hover:text-brand-700">
                        <Plus className="size-3.5" aria-hidden /> {start.label}
                      </Link>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        );
      })}

      <Sheet open={Boolean(open)} onOpenChange={(o) => { if (!o) setOpen(null); }}
        title={open?.item.name ?? ""} header={open ? <Avatar name={open.item.name} size="lg" /> : undefined}
        subtitle={open ? (
          <span className="flex flex-wrap items-center gap-2">
            <span>{KIND[open.item.kind]}{open.item.ref ? <> · <span className="font-mono">{open.item.ref}</span></> : null}</span>
            {open.item.test && <Badge tone="slate">Test</Badge>}
          </span>
        ) : undefined}
        footer={open && next ? (
          <>
            <Button asChild className="flex-1"><Link href={next.href}>{next.label} <ArrowRight aria-hidden /></Link></Button>
            <Button asChild variant="outline"><Link href={open.item.href}>Open</Link></Button>
          </>
        ) : undefined}>
        {open && (
          <>
            <div className="mb-5 rounded-xl border border-brand-100 bg-brand-50/50 px-4 py-3">
              <p className="text-xs font-medium text-brand-800">Step {open.stage + 1} of 13 · {stages[open.stage]?.title}</p>
              <p className="mt-1 text-sm text-ink">{STAGE_NEXT[open.stage]?.text}</p>
              {open.item.note && <p className={cn("mt-1.5 text-sm font-medium", open.item.warn ? "text-amber-800" : "text-ink/80")}>{open.item.note}</p>}
            </div>
            {open.item.phone && <div className="mb-5 flex flex-wrap gap-2"><SheetContact phone={open.item.phone} message={`Hi ${open.item.name}, `} /></div>}
            <SheetSection title="Details" rows={[
              { label: "Trip", value: open.item.line || null },
              { label: open.item.whenKind ?? "Date", value: open.item.whenFull },
              { label: "Mobile", value: open.item.phone ? <span className="tabular-nums">{open.item.phone}</span> : null },
            ]} />
          </>
        )}
      </Sheet>
    </section>
  );
}
