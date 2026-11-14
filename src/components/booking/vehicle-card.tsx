"use client";

import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Check, ChevronDown, Info, MessageSquareQuote, X } from "lucide-react";
import { useId, useState } from "react";
import { VehicleBadges, VehicleSpecs, vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { LinkButton } from "@/components/ui/pending-buttons";
import { cn, formatINR } from "@/lib/utils";
import type { VehicleModel } from "@/modules/content/types";
import type { FareResult } from "@/modules/fares/engine";

const MAX_AMENITIES = 3;

/**
 * Compact results card, same visual language as the fleet card. Phones: photo, details, price row.
 * sm: photo left, details + price row right. lg: photo | details | price column.
 * The full fare breakdown lives in a collapsible panel so the list stays short.
 */
export function VehicleResultCard({ model, fare, categoryName, priority = false }: { model: VehicleModel; fare: FareResult; categoryName?: string; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const img = model.images[0];
  const priced = fare.kind === "priced" ? fare : null;
  const extra = model.amenities.length - MAX_AMENITIES;

  return (
    <SpotlightCard as="article" glowBorder className={vehicleCardSurface}>
      <div className="grid sm:grid-cols-[200px_1fr] lg:grid-cols-[220px_1fr_210px]">
        {/* Photo */}
        <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-50 to-surface sm:row-span-2 sm:aspect-auto sm:min-h-40 lg:row-span-1">
          {img && (
            <SmartImage src={img.url} alt={img.alt || model.name} fill priority={priority} sizes="(min-width:1024px) 220px, (min-width:640px) 200px, 100vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
          )}
          <VehicleBadges model={model} category={categoryName} />
        </div>

        {/* Details */}
        <div className="relative z-[3] flex min-w-0 flex-col justify-center gap-1.5 px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4 lg:py-4">
          <h3 className="truncate text-base leading-snug font-semibold text-ink">{model.name}</h3>
          <VehicleSpecs model={model} />
          {model.amenities.length > 0 && (
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-ink/70">
              <Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
              <span className="truncate">{model.amenities.slice(0, MAX_AMENITIES).join(" · ")}{extra > 0 && <span className="text-muted"> · +{extra} more</span>}</span>
            </p>
          )}
          {priced && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={panelId}
              className="mt-1 inline-flex w-fit items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              {open ? "Hide fare breakdown" : "Fare breakdown"}
              <ChevronDown className={cn("size-3.5 transition-transform duration-300", open && "rotate-180")} aria-hidden />
            </button>
          )}
        </div>

        {/* Price + action: footer row below lg, right column from lg */}
        <div className="relative z-[3] flex items-center justify-between gap-4 border-t border-line/70 px-4 py-3 sm:px-5 lg:flex-col lg:items-end lg:justify-center lg:gap-3 lg:border-t-0 lg:border-l lg:py-4">
          {priced ? (
            <div className="min-w-0 leading-tight lg:text-right">
              <p className="text-[11px] font-medium tracking-wide text-muted uppercase">Estimated total</p>
              <p className="font-display text-xl font-extrabold text-ink tabular-nums sm:text-2xl">{formatINR(priced.total)}</p>
              <p className="text-[11px] text-muted">{priced.tax ? `incl. ${formatINR(priced.tax)} taxes` : "before tolls & parking"}</p>
            </div>
          ) : (
            <div className="min-w-0 leading-tight lg:text-right">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink"><MessageSquareQuote className="size-4 text-brand-500" aria-hidden />Custom quote</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{fare.kind === "quote" ? fare.reason : ""}</p>
            </div>
          )}
          <LinkButton href={`/book/review?vehicle=${model.slug}`} variant={priced ? "primary" : "outline"} className="h-10 shrink-0 px-4 lg:w-full">
            {priced ? "Select" : "Send enquiry"} <ArrowRight aria-hidden />
          </LinkButton>
        </div>
      </div>

      {/* Fare breakdown panel */}
      <AnimatePresence initial={false}>
        {priced && open && (
          <m.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-[3] overflow-hidden border-t border-line/70 bg-surface/50"
          >
            <div className="space-y-4 p-4 text-sm sm:p-5">
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                {[
                  ["Base fare", formatINR(priced.subtotal)],
                  ["Included km", priced.includedKm ? `${priced.includedKm} km` : "—"],
                  ["Extra km", priced.extraKmRate ? `${formatINR(priced.extraKmRate)}/km` : "—"],
                  [priced.discount ? "Discount" : "Taxes", priced.discount ? `− ${formatINR(priced.discount.amount)}` : priced.taxPercent ? `${priced.taxPercent}%` : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-line/70 sm:block"><dt className="text-[11px] text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>
                ))}
              </dl>
              <div className="grid gap-4 sm:grid-cols-2">
                <ul className="space-y-1.5">
                  {priced.lines.map((l) => (
                    <li key={l.label} className="flex justify-between gap-3">
                      <span>{l.label}{l.formula && <span className="block text-xs text-muted">{l.formula}</span>}</span>
                      <span className="font-medium tabular-nums">{formatINR(l.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-2">
                  <ul className="space-y-1">{priced.inclusions.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />{i}</li>)}</ul>
                  <ul className="space-y-1">{priced.exclusions.map((i) => <li key={i} className="flex gap-2 text-muted"><X className="mt-0.5 size-4 shrink-0 text-rose-500" aria-hidden />{i}</li>)}</ul>
                </div>
              </div>
              {priced.notes.map((n) => <p key={n} className="flex gap-2 text-xs text-muted"><Info className="size-3.5 shrink-0" aria-hidden />{n}</p>)}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </SpotlightCard>
  );
}
