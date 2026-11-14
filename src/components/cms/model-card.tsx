import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { VehicleBadges, VehicleSpecs, vehicleCardSurface } from "@/components/fleet/vehicle-meta";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { SmartImage } from "@/components/site/smart-image";
import { formatINR, istDate } from "@/lib/utils";
import { startingPrice, type PricingData } from "@/modules/fares/engine";
import type { VehicleModel } from "@/modules/content/types";

/**
 * Compact fleet card (fleet, category and related-vehicle grids): image-led, price on a glass pill,
 * then a two-line body. The whole card is one link; React Bits spotlight + border glow on hover.
 */
export function ModelCard({ model, pricing, priority = false }: { model: VehicleModel; pricing: PricingData; priority?: boolean }) {
  const p = startingPrice(model.id, pricing, istDate(new Date()));
  const img = model.images[0];

  return (
    <SpotlightCard
      as="article"
      glowBorder
      className={vehicleCardSurface}
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-50 to-surface">
        {img && (
          <SmartImage src={img.url} alt={img.alt || model.name} fill priority={priority} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink/55 via-ink/15 to-transparent" aria-hidden />

        <VehicleBadges model={model} />

        <p className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs text-ink shadow-sm backdrop-blur">
          {p.perKm
            ? <>From <strong className="font-display text-sm font-bold tabular-nums">{formatINR(p.perKm)}</strong><span className="text-muted">/km</span></>
            : <span className="font-semibold text-ink/80">Rates on request</span>}
        </p>
      </div>

      {/* Not positioned, so the title link's overlay spans the whole card (image included). */}
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] leading-snug font-semibold text-ink">
            <Link href={`/vehicles/${model.slug}`} className="after:absolute after:inset-0 after:z-[4]">{model.name}</Link>
          </h3>
          <VehicleSpecs model={model} className="mt-1" />
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-ink/70 ring-1 ring-line transition-all duration-300 group-hover:bg-brand-500 group-hover:text-white group-hover:ring-brand-500" aria-hidden>
          <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:rotate-45" />
        </span>
      </div>
    </SpotlightCard>
  );
}
