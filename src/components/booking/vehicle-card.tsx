"use client";

import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Check, ChevronDown, Info, MessageSquareQuote } from "lucide-react";
import { useId, useState } from "react";
import { VehicleBadges, VehicleSpecs, vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { LinkButton } from "@/components/ui/pending-buttons";
import { cn, formatINR } from "@/lib/utils";
import type { VehicleModel } from "@/modules/content/types";
import { hasPermitLine, type FareResult } from "@/modules/fares/engine";
import { FareBreakdown } from "./fare-breakdown";

const MAX_AMENITIES = 3;

/**
 * Compact results card, same visual language as the fleet card. Phones: photo, details, price row.
 * sm: photo left, details + price row right. xl: photo | details | price column (up to there the route shares the row).
 * The full fare breakdown lives in a collapsible panel so the list stays short.
 */
export function VehicleResultCard({ model, fare, categoryName, priority = false }: { model: VehicleModel; fare: FareResult; categoryName?: string; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const img = model.images[0];
  const priced = fare.kind === "priced" ? fare : null;
  // An outstation trip whose distance we confirm later: the rate per km, and the least the trip can cost.
  const rate = fare.kind === "quote" ? fare.rate : undefined;
  const extra = model.amenities.length - MAX_AMENITIES;
  // Outstation fares go by distance: the rate per km is on the card, and so is what the fare leaves out.
  const outstation = priced?.distanceKm != null || rate != null;

  return (
    <SpotlightCard as="article" glowBorder className={vehicleCardSurface}>
      <div className="grid sm:grid-cols-[200px_1fr] xl:grid-cols-[220px_1fr_210px]">
        {/* Photo */}
        <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-50 to-surface sm:row-span-2 sm:aspect-auto sm:min-h-40 xl:row-span-1">
          {img && (
            <SmartImage src={img.url} alt={img.alt || model.name} fill priority={priority} sizes="(min-width:640px) 220px, 100vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
          )}
          <VehicleBadges model={model} category={categoryName} />
        </div>

        {/* Details */}
        <div className="relative z-[3] flex min-w-0 flex-col justify-center gap-1.5 px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4 xl:py-4">
          <h3 className="truncate text-base leading-snug font-semibold text-ink">{model.name}</h3>
          <VehicleSpecs model={model} />
          {model.amenities.length > 0 && (
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-ink/70">
              <Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
              <span className="truncate">{model.amenities.slice(0, MAX_AMENITIES).join(" · ")}{extra > 0 && <span className="text-muted"> · +{extra} more</span>}</span>
            </p>
          )}
          {outstation && (
            <p className="flex items-start gap-1.5 text-xs text-muted">
              <Info className="mt-px size-3.5 shrink-0" aria-hidden /> {hasPermitLine(fare) ? "Driver bata, toll and parking are extra" : "Driver bata, toll, parking and state permit are extra"}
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

        {/* Price + action: footer row below xl, right column from xl */}
        <div className="relative z-[3] flex items-center justify-between gap-4 border-t border-line/70 px-4 py-3 sm:px-5 xl:flex-col xl:items-end xl:justify-center xl:gap-3 xl:border-t-0 xl:border-l xl:py-4">
          {priced ? (
            <div className="min-w-0 leading-tight xl:text-right">
              <p className="text-xs font-medium text-muted">Estimated fare</p>
              <p className="font-display text-xl font-extrabold text-ink tabular-nums sm:text-2xl">{formatINR(priced.total)}</p>
              {outstation && <p className="mt-0.5 max-w-48 text-xs text-ink/80">{priced.lines[0]?.formula}</p>}
              {(priced.tax > 0 || !outstation) && <p className="text-[11px] text-muted">{priced.tax ? `Includes ${formatINR(priced.tax)} GST` : "Toll and parking extra"}</p>}
            </div>
          ) : rate ? (
            <div className="min-w-0 leading-tight xl:text-right">
              <p className="text-xs font-medium text-muted">{rate.minimumTotal ? "Fare from" : "Rate"}</p>
              <p className="font-display text-xl font-extrabold text-ink tabular-nums sm:text-2xl">{rate.minimumTotal ? formatINR(rate.minimumTotal) : `${formatINR(rate.perKm)}/km`}</p>
              <p className="mt-0.5 max-w-48 text-xs text-ink/80">{rate.minimumKm ? `${formatINR(rate.perKm)} a km, for at least ${rate.minimumKm} km` : "We confirm the distance"}</p>
              {rate.minimumTotal && rate.taxPercent > 0 && <p className="text-[11px] text-muted">Includes GST</p>}
            </div>
          ) : (
            <div className="min-w-0 leading-tight xl:text-right">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink"><MessageSquareQuote className="size-4 text-brand-500" aria-hidden />Custom quote</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{fare.kind === "quote" ? fare.reason : ""}</p>
            </div>
          )}
          <LinkButton href={`/book/review?vehicle=${model.slug}`} variant={priced || rate ? "primary" : "outline"} className="h-10 shrink-0 px-4 xl:w-full">
            {priced || rate ? "Select" : "Send enquiry"} <ArrowRight aria-hidden />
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
            <div className="px-4 py-4 sm:px-5 sm:py-5">
              <FareBreakdown fare={priced} listHeading="h4" />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </SpotlightCard>
  );
}
