"use client";

import { BadgeCheck, Star } from "lucide-react";
import { A11y, Autoplay, Keyboard, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/pagination";
import type { Testimonial } from "@/modules/content/types";
import { GoogleG } from "./google-g";

const AVATAR = ["bg-[#1a73e8]", "bg-[#e8710a]", "bg-[#188038]", "bg-[#a142f4]", "bg-[#d93025]", "bg-[#12b5cb]"];

function ReviewCard({ t, i }: { t: Testimonial; i: number }) {
  // The Google badge goes only on reviews the admin marked as coming from Google; the others say where they came from.
  const fromGoogle = t.source === "google";
  const sample = t.customer_name.startsWith("[Sample]");
  return (
    <figure className="flex h-full flex-col rounded-2xl bg-white p-6 text-ink shadow-xl shadow-black/20 ring-1 ring-white/60">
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
        {fromGoogle && (
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-line">
            <GoogleG className="size-5" label="Google review" />
          </span>
        )}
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
        {sample ? (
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

/** The last slide: one click to the business's Google review form. */
function ReviewCta({ href }: { href: string }) {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-dashed border-white/30 bg-white/[0.06] p-6 text-white backdrop-blur-sm">
      <span className="grid size-11 place-items-center rounded-full bg-white shadow-sm"><GoogleG className="size-6" /></span>
      <p className="mt-4 text-lg font-semibold">Travelled with us?</p>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-white/70">Tell other travellers how your trip went. Your review goes on our Google profile.</p>
      <a href={href} target="_blank" rel="noopener noreferrer"
        className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink transition hover:bg-amber-50">
        <Star className="size-4 fill-[#fbbc04] text-[#fbbc04]" aria-hidden /> Write a review
      </a>
    </div>
  );
}

export default function TestimonialSlider({ items, reviewUrl }: { items: Testimonial[]; reviewUrl?: string }) {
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
      centerInsufficientSlides
      className="reviews-swiper !pb-12"
    >
      {items.map((t, i) => (
        <SwiperSlide key={t.id} className="!h-auto">
          <ReviewCard t={t} i={i} />
        </SwiperSlide>
      ))}
      {reviewUrl && (
        <SwiperSlide className="!h-auto">
          <ReviewCta href={reviewUrl} />
        </SwiperSlide>
      )}
    </Swiper>
  );
}
