"use client";

import { BadgeCheck, Star } from "lucide-react";
import { A11y, Autoplay, Keyboard, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/pagination";
import type { Testimonial } from "@/modules/content/types";

export function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const AVATAR = ["bg-[#1a73e8]", "bg-[#e8710a]", "bg-[#188038]", "bg-[#a142f4]", "bg-[#d93025]", "bg-[#12b5cb]"];

function ReviewCard({ t, i }: { t: Testimonial; i: number }) {
  // The Google look is reserved for reviews the admin marked as coming from Google AND verified.
  const fromGoogle = t.source === "google" && t.verified;
  return (
    <figure className="flex h-full flex-col rounded-2xl bg-white p-6 text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]">
      <div className="flex items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full text-lg font-semibold text-white ${AVATAR[i % AVATAR.length]}`} aria-hidden>
          {t.customer_name.trim()[0]?.toUpperCase()}
        </span>
        <figcaption className="min-w-0 flex-1">
          <span className="flex items-center gap-1 font-semibold">
            <span className="truncate">{t.customer_name}</span>
            {t.verified && <BadgeCheck className="size-4 shrink-0 text-[#1a73e8]" aria-label="Verified customer" />}
          </span>
          {(t.trip_description || t.location) && <span className="block truncate text-xs text-muted">{[t.trip_description, t.location].filter(Boolean).join(" · ")}</span>}
        </figcaption>
        {fromGoogle && <GoogleG className="size-6 shrink-0" />}
      </div>
      {t.rating && (
        <div className="mt-4 flex gap-0.5" role="img" aria-label={`${t.rating} out of 5 stars`}>
          {Array.from({ length: 5 }).map((_, k) => (
            <Star key={k} className={`size-[18px] ${k < t.rating! ? "fill-[#fbbc04] text-[#fbbc04]" : "fill-line text-line"}`} aria-hidden />
          ))}
        </div>
      )}
      <blockquote className="mt-3 line-clamp-6 flex-1 text-[15px] leading-relaxed text-ink/80">{t.quote}</blockquote>
      <div className="mt-5 flex items-center gap-1.5 border-t border-line/70 pt-4 text-xs font-medium text-muted">
        {t.customer_name.startsWith("[Sample]") ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Sample review, not a real customer</span>
        ) : fromGoogle ? (
          <><GoogleG className="size-3.5" /> Posted on Google</>
        ) : t.verified ? (
          <><BadgeCheck className="size-3.5 text-emerald-600" aria-hidden /> Verified customer</>
        ) : (
          <>Customer feedback</>
        )}
      </div>
    </figure>
  );
}

export default function TestimonialSlider({ items }: { items: Testimonial[] }) {
  return (
    <Swiper
      modules={[Pagination, A11y, Keyboard, Autoplay]}
      pagination={{ clickable: true }}
      keyboard
      autoplay={{ delay: 6000, disableOnInteraction: true, pauseOnMouseEnter: true }}
      a11y={{ enabled: true }}
      spaceBetween={20}
      slidesPerView={1.08}
      breakpoints={{ 640: { slidesPerView: 2.05 }, 1024: { slidesPerView: 3 } }}
      className="reviews-swiper !pb-12"
    >
      {items.map((t, i) => (
        <SwiperSlide key={t.id} className="!h-auto">
          <ReviewCard t={t} i={i} />
        </SwiperSlide>
      ))}
    </Swiper>
  );
}
