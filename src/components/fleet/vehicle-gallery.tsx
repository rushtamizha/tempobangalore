"use client";

import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";
import { useState } from "react";
import { A11y, Keyboard } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperType } from "swiper/types";
import "swiper/css";
import { SmartImage } from "@/components/site/smart-image";
import { cn } from "@/lib/utils";
import type { VehicleImage, VehicleImageView } from "@/modules/content/types";

const VIEW_LABEL: Record<VehicleImageView, string> = { exterior: "Exterior", interior: "Interior", seats: "Seats", luggage: "Luggage", other: "More" };

const navBtn = "grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow-md ring-1 ring-black/5 backdrop-blur transition hover:bg-white disabled:opacity-0";

/**
 * Product-style gallery: main viewer (swipe, arrows, keyboard) and a thumbnail rail.
 * Degrades to a single framed photo when only one exists.
 */
export function VehicleGallery({ images, name }: { images: VehicleImage[]; name: string }) {
  const [main, setMain] = useState<SwiperType | null>(null);
  const [index, setIndex] = useState(0);

  const many = images.length > 1;
  const current = images[index];

  if (!images.length) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-[var(--radius-card)] border border-line/80 bg-gradient-to-br from-brand-50 to-surface text-muted">
        <span className="flex flex-col items-center gap-2 text-sm"><ImageIcon className="size-8" aria-hidden />Photos coming soon</span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Main viewer */}
      <div className="group/gallery relative aspect-[16/10] overflow-hidden rounded-[var(--radius-card)] border border-line/80 bg-gradient-to-br from-brand-50 to-surface">
        <Swiper
          modules={[Keyboard, A11y]}
          keyboard={{ enabled: true }}
          a11y={{ enabled: true, prevSlideMessage: "Previous photo", nextSlideMessage: "Next photo" }}
          onSwiper={setMain}
          onSlideChange={(s) => setIndex(s.activeIndex)}
          className="!absolute inset-0 size-full"
        >
          {images.map((img, i) => (
            <SwiperSlide key={`${img.url}-${i}`}>
              <div className="relative size-full">
                <SmartImage src={img.url} alt={img.alt || name} fill priority={i === 0} sizes="(min-width:1024px) 58vw, 100vw" className="object-cover" />
              </div>
            </SwiperSlide>
          ))}
        </Swiper>

        <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-sm backdrop-blur">
          {VIEW_LABEL[current?.view ?? "exterior"]}{current?.alt ? ` · ${current.alt}` : ""}
        </span>

        {many && (
          <>
            <div className="absolute inset-y-0 left-3 z-10 flex items-center opacity-100 transition sm:opacity-0 sm:group-hover/gallery:opacity-100">
              <button type="button" onClick={() => main?.slidePrev()} disabled={index === 0} className={navBtn} aria-label="Previous photo"><ChevronLeft className="size-5" /></button>
            </div>
            <div className="absolute inset-y-0 right-3 z-10 flex items-center opacity-100 transition sm:opacity-0 sm:group-hover/gallery:opacity-100">
              <button type="button" onClick={() => main?.slideNext()} disabled={index === images.length - 1} className={navBtn} aria-label="Next photo"><ChevronRight className="size-5" /></button>
            </div>
            <span className="absolute right-3 bottom-3 z-10 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-semibold text-white tabular-nums backdrop-blur" aria-live="polite">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {/* Thumbnail rail (plain scroll row, left-aligned with the viewer) */}
      {many && (
        <div className="-mx-0.5 flex gap-2 overflow-x-auto px-0.5 py-0.5" data-lenis-prevent>
          {images.map((img, i) => (
            <button key={`${img.url}-t-${i}`} type="button" onClick={() => main?.slideTo(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === index || undefined}
              className={cn("relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-xl ring-2 transition sm:w-24",
                i === index ? "ring-brand-500" : "opacity-70 ring-transparent hover:opacity-100 hover:ring-line")}>
              <SmartImage src={img.url} alt="" fill sizes="96px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
