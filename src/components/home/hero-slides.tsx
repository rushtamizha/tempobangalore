"use client";

import { Autoplay, EffectFade } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/effect-fade";
import { SmartImage } from "@/components/site/smart-image";

/** Auto-crossfading hero background. Decorative only (alt=""), so no controls; the first slide is the LCP image. */
export function HeroSlides({ images }: { images: string[] }) {
  if (images.length < 2) {
    return images[0] ? <SmartImage src={images[0]} alt="" fill priority fetchPriority="high" sizes="100vw" className="hero-kenburns-once object-cover" /> : null;
  }
  return (
    <Swiper
      modules={[Autoplay, EffectFade]}
      effect="fade"
      fadeEffect={{ crossFade: true }}
      speed={1400}
      loop
      allowTouchMove={false}
      autoplay={{ delay: 5000, disableOnInteraction: false }}
      className="hero-slides !absolute inset-0 !z-0 size-full"
      aria-hidden
    >
      {images.map((src, i) => (
        <SwiperSlide key={`${src}-${i}`} className="overflow-hidden">
          <SmartImage
            src={src}
            alt=""
            fill
            priority={i === 0}
            fetchPriority={i === 0 ? "high" : "low"}
            sizes="100vw"
            className="hero-kenburns object-cover"
          />
        </SwiperSlide>
      ))}
    </Swiper>
  );
}
