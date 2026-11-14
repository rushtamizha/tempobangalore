import { Armchair, Crown, Snowflake, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VehicleModel } from "@/modules/content/types";

/** One-line spec summary (seats · AC · layout) shared by every vehicle card. */
export function VehicleSpecs({ model, className }: { model: VehicleModel; className?: string }) {
  const specs = [
    { icon: Users, text: `${model.seats} seats` },
    { icon: Snowflake, text: model.is_ac ? "AC" : "Non-AC" },
    ...(model.seating_layout ? [{ icon: Armchair, text: model.seating_layout }] : []),
  ];
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted", className)} aria-label="Specifications">
      {specs.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-center gap-1 whitespace-nowrap"><Icon className="size-3.5 shrink-0 text-brand-500" aria-hidden />{text}</li>
      ))}
    </ul>
  );
}

/** Luxury / on-enquiry / category badges for the top-left corner of a vehicle photo. */
export function VehicleBadges({ model, category }: { model: VehicleModel; category?: string }) {
  if (!category && !model.is_luxury && model.availability !== "enquiry_only") return null;
  return (
    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
      {category && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-ink shadow-sm backdrop-blur">{category}</span>}
      {model.is_luxury && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-ink shadow-sm"><Crown className="size-3" aria-hidden />Luxury</span>}
      {model.availability === "enquiry_only" && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-amber-700 shadow-sm backdrop-blur">On enquiry</span>}
    </div>
  );
}

/** Shared surface for vehicle cards: soft ring, light shadow, lift on hover (pairs with SpotlightCard). */
export const vehicleCardSurface =
  "rounded-2xl bg-white shadow-[0_1px_2px_rgb(15_23_42/0.06)] ring-1 ring-line/80 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgb(15_23_42/0.35)]";
