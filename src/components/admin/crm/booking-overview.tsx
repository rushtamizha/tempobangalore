import type { LucideIcon } from "lucide-react";
import { ArrowRight, CircleAlert, MessageCircle, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BOOKING_STAGES, crewMessage, whatsappLink, type CrewTrip } from "@/modules/crm/shared";
import { STAGE_NEXT as NEXT, STAGE_PHASES as PHASES } from "@/modules/crm/stages";
import { Panel, Plate } from "../ui";
import { TabLink } from "./record-tabs";

/** Key facts under the booking header, in one card. Two per row on phones (short label/value pairs). */
export function SummaryStrip({ items }: { items: { icon: LucideIcon; label: string; value: ReactNode; sub?: ReactNode; tone?: "warn" | "good" | "bad" }[] }) {
  return (
    <section aria-label="Booking summary" className="overflow-hidden rounded-2xl border border-line bg-white">
      {/* 1px gaps over a line-coloured background draw the dividers; always 6 items so every row is full. */}
      <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {items.map(({ icon: Icon, label, value, sub, tone }) => (
          <div key={label} className="min-w-0 bg-white px-4 py-4 sm:px-5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon className="size-3.5 shrink-0" aria-hidden />{label}</dt>
            <dd className={cn("mt-1 line-clamp-2 text-sm font-medium text-ink tabular-nums [overflow-wrap:anywhere] sm:text-[15px]",
              tone === "warn" && "text-amber-700", tone === "good" && "text-emerald-700", tone === "bad" && "text-red-600")}
              title={typeof value === "string" ? value : undefined}>{value}</dd>
            {sub && <dd className="mt-0.5 line-clamp-2 text-xs text-muted [overflow-wrap:anywhere]" title={typeof sub === "string" ? sub : undefined}>{sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

export type StageState = "done" | "skipped" | "current" | "todo";

/**
 * The 13 steps grouped into 4 phases, with the next step spelled out. `flowNext` replaces the step's usual hint while
 * the blue button at the top of the booking runs the step.
 */
export function ProgressCard({ stages, closedNote, flowNext }: { stages: StageState[]; closedNote?: ReactNode; flowNext?: string }) {
  const current = stages.indexOf("current");
  const done = stages.filter((s) => s === "done").length;
  const next = current >= 0 ? NEXT[current] : undefined;
  return (
    <section aria-label="Booking progress" className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-ink">
          {closedNote ? "Closed" : current >= 0 ? <>Step {current + 1} of 13 <span className="font-normal text-muted">·</span> {BOOKING_STAGES[current]}</> : "All steps done"}
        </h2>
        <p className="text-xs text-muted tabular-nums">{done} of 13 done</p>
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        {PHASES.map((phase) => {
          const states = phase.steps.map((i) => stages[i]!);
          const here = phase.steps.find((i) => stages[i] === "current");
          const complete = states.every((s) => s === "done" || s === "skipped");
          return (
            <li key={phase.name} className="min-w-0">
              <p className={cn("text-xs font-medium", here !== undefined ? "text-brand-700" : complete ? "text-emerald-700" : "text-muted")}>{phase.name}</p>
              <div className="mt-1.5 flex gap-1" aria-hidden>
                {phase.steps.map((i) => (
                  <span key={i} title={`${i + 1}. ${BOOKING_STAGES[i]}: ${stages[i]}`}
                    className={cn("h-1.5 flex-1 rounded-full",
                      stages[i] === "done" && "bg-emerald-500", stages[i] === "current" && "bg-brand-500 ring-2 ring-brand-100",
                      stages[i] === "skipped" && "bg-slate-200", stages[i] === "todo" && "bg-line")} />
                ))}
              </div>
              <p className="mt-1.5 hidden truncate text-xs text-muted sm:block">
                {here !== undefined ? BOOKING_STAGES[here] : complete ? (states.every((s) => s === "skipped") ? "Skipped" : "Done") : "Not started"}
              </p>
            </li>
          );
        })}
      </ol>
      <span className="sr-only">{stages.map((s, i) => `${BOOKING_STAGES[i]}: ${s}`).join(", ")}</span>
      {closedNote ? (
        <p className="mt-3.5 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{closedNote}</p>
      ) : flowNext ? (
        <p className="mt-3.5 flex items-start gap-2 rounded-xl bg-brand-50/60 px-3 py-2.5 text-sm text-ink">
          <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
          <span><span className="font-semibold">Next:</span> {flowNext}</span>
        </p>
      ) : next ? (
        <p className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-brand-50/60 px-3 py-2.5 text-sm text-ink">
          <ArrowRight className="size-4 shrink-0 text-brand-600" aria-hidden />
          <span><span className="font-semibold">Next:</span> {next.text}</span>
          {next.tab && <TabLink tab={next.tab} className={cn(buttonVariants({ size: "sm" }), "ml-auto hover:text-white")}>{next.action} <ArrowRight aria-hidden /></TabLink>}
        </p>
      ) : null}
    </section>
  );
}

/** Label-above-value properties for record cards. Long values take the full width. */
export function PropertyGrid({ items }: { items: { label: string; value: ReactNode; wide?: boolean }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      {items.map((it) => (
        <div key={it.label} className={cn("min-w-0", it.wide && "col-span-2")}>
          <dt className="text-xs font-medium text-muted">{it.label}</dt>
          <dd className="mt-0.5 text-sm text-ink [overflow-wrap:anywhere]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The assigned vehicle, and the driver and the vendor with Call and a WhatsApp button that sends them the trip: pickup,
 * route, vehicle and the guest's contact, without prices. Nothing shows until a vehicle or a driver is assigned.
 */
export function CrewPanel({ vehicle, model, trip, driver, vendor }: {
  vehicle: string | null; model: string; trip: CrewTrip;
  driver: { name: string; phone: string } | null;
  /** Only for staff who can see vendors. */
  vendor: { name: string; phone: string } | null;
}) {
  const crew = [...(driver ? [{ role: "Driver", ...driver }] : []), ...(vendor ? [{ role: "Vendor", ...vendor }] : [])];
  if (!vehicle && !crew.length) return null;
  const line = { vehicle, driverName: driver?.name, driverPhone: driver?.phone };
  return (
    <Panel title="Vehicle and driver" description="Send them the trip on WhatsApp: pickup, route, vehicle and the guest's contact, without prices.">
      <div className="divide-y divide-line">
        {vehicle && (
          <div className="pb-3 last:pb-0">
            <p className="text-xs font-medium text-muted">Vehicle</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink"><Plate>{vehicle}</Plate> {model}</p>
          </div>
        )}
        {crew.map((c) => (
          <div key={c.role} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-xs font-medium text-muted">{c.role}</p>
              <p className="mt-0.5 truncate text-sm text-ink">{c.name}{c.phone && <span className="text-muted"> · {c.phone}</span>}</p>
            </div>
            {c.phone ? (
              <div className="flex gap-1.5">
                <a href={`tel:${c.phone}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Phone className="size-4" aria-hidden /> Call</a>
                <a href={whatsappLink(c.phone, crewMessage(`Hi ${c.name}`, trip, line))} target="_blank" rel="noopener" className={buttonVariants({ variant: "success", size: "sm" })}>
                  <MessageCircle className="size-4" aria-hidden /> Send trip
                </a>
              </div>
            ) : <span className="text-xs text-muted">No mobile number saved</span>}
          </div>
        ))}
      </div>
    </Panel>
  );
}
