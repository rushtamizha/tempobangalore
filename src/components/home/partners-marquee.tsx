"use client";

import { Autoplay } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import { SmartImage } from "@/components/site/smart-image";
import type { Partner } from "@/modules/content/types";

const MIN_SLIDES = 12; // loop mode needs more slides than fit on screen
/** Fewer logos than this sit still in one centred row: a few logos repeated across a moving strip look broken. */
const MIN_TO_SCROLL = 6;

/**
 * Partner logos as a continuous auto-slide: Swiper autoplay with no delay and a linear transition.
 * Pauses on hover and stops for visitors who prefer reduced motion. Repeated logos are hidden from screen readers.
 */
export function PartnersMarquee({ partners }: { partners: Partner[] }) {
  if (partners.length < MIN_TO_SCROLL) {
    return (
      <ul className="flex flex-wrap items-center justify-center gap-x-14 gap-y-8">
        {partners.map((p) => (
          <li key={p.id} className="opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0">
            <SmartImage src={p.logo_url} alt={p.name} width={140} height={48} className="h-10 w-auto object-contain" />
          </li>
        ))}
      </ul>
    );
  }
  const copies = Math.max(2, Math.ceil(MIN_SLIDES / partners.length));
  const slides = Array.from({ length: copies }, (_, copy) => partners.map((p) => ({ p, copy }))).flat();

  return (
    <div className="[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <Swiper
        className="partners-swiper"
        modules={[Autoplay]}
        loop
        slidesPerView="auto"
        spaceBetween={56}
        speed={4500}
        allowTouchMove={false}
        autoplay={{ delay: 0, disableOnInteraction: false, pauseOnMouseEnter: true }}
        onSwiper={(s) => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) s.autoplay.stop(); }}
      >
        {slides.map(({ p, copy }, i) => (
          <SwiperSlide key={`${p.id}-${i}`} className="w-auto!" aria-hidden={copy > 0 || undefined}>
            <div className="opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0">
              <SmartImage src={p.logo_url} alt={copy === 0 ? p.name : ""} width={140} height={48} className="h-10 w-auto object-contain" />
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
