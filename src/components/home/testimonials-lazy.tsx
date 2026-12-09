"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { Testimonial } from "@/modules/content/types";

// Swiper is below the fold, so it loads on the client after hydration. The placeholders match the slides a screen shows.
const Slider = dynamic(() => import("./testimonials"), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 gap-5 pb-12 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => <Skeleton key={i} className={cn("h-64 rounded-2xl bg-white/10", i > 0 && "hidden sm:block", i > 1 && "sm:hidden lg:block")} />)}
    </div>
  ),
});

export function Testimonials({ items, reviewUrl }: { items: Testimonial[]; reviewUrl?: string }) {
  return <Slider items={items} reviewUrl={reviewUrl} />;
}
