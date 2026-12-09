import { Star } from "lucide-react";
import type { SiteSettings, Testimonial } from "@/modules/content/types";
import { GoogleG } from "./google-g";
import { Testimonials } from "./testimonials-lazy";

/**
 * Reviews under "Why book with us": testimonials from Admin → Testimonials, word for word, in a slider, and a link to
 * the business's Google review form (Admin → Settings → Google review link). Hidden when there's neither.
 */
export function ReviewsBand({ testimonials, site }: { testimonials: Testimonial[]; site: SiteSettings }) {
  const reviewUrl = site.googleReviewsUrl || undefined;
  if (!testimonials.length && !reviewUrl) return null;
  const rating = site.googleRating;

  return (
    <section className="reviews-band section" aria-labelledby="reviews-h">
      <div className="container-x">
        <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow mb-2 !text-amber-300">Reviews</p>
            <h2 id="reviews-h" className="text-3xl font-bold text-white sm:text-4xl">What our travellers say</h2>
          </div>
          {(rating || reviewUrl) && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* Only the genuine rating and count entered in Admin → Settings */}
              {rating && (
                <div className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15 backdrop-blur-sm">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white"><GoogleG className="size-6" /></span>
                  <span>
                    <span className="flex items-center gap-2">
                      <strong className="text-xl text-white">{rating.value.toFixed(1)}</strong>
                      <span className="flex" role="img" aria-label={`${rating.value.toFixed(1)} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, k) => (
                          <Star key={k} className={`size-4 ${k < Math.round(rating.value) ? "fill-[#fbbc04] text-[#fbbc04]" : "fill-white/25 text-white/25"}`} aria-hidden />
                        ))}
                      </span>
                    </span>
                    <span className="text-xs text-white/70">{rating.count.toLocaleString("en-IN")} Google reviews</span>
                  </span>
                </div>
              )}
              {reviewUrl && (
                <a href={reviewUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-white px-6 text-sm font-semibold text-ink shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:bg-amber-50 sm:w-auto">
                  <GoogleG className="size-5" /> Review us on Google
                </a>
              )}
            </div>
          )}
        </div>
        <Testimonials items={testimonials.slice(0, 12)} reviewUrl={reviewUrl} />
      </div>
    </section>
  );
}
