"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/misc";
import type { Testimonial } from "@/modules/content/types";

// Swiper is below the fold — load it only on the client, after hydration.
const Slider = dynamic(() => import("./testimonials"), {
  ssr: false,
  loading: () => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60 bg-white/10" />)}</div>,
});

export function Testimonials({ items }: { items: Testimonial[] }) {
  return <Slider items={items} />;
}
