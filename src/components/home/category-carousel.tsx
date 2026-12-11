"use client";

import { Children, isValidElement, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** How long each card stays in place before the row moves on by itself. */
const STEP_MS = 6000;
/** A scroll this soon after a finger, trackpad or key on the row is the visitor's own, not one of the row's moves. */
const USER_SCROLL_MS = 1500;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const reducedMotionNow = () => window.matchMedia(REDUCED_MOTION).matches;
const reducedMotionOnServer = () => false;

interface View {
  /** Index of the first card in view. */
  first: number;
  /** Cards in the row, counting the placeholder for cards still to come. */
  slides: number;
  /** How many cards fit side by side at this width. */
  perView: number;
  atEnd: boolean;
  /** Every card is already in view, so there is nothing to move. */
  fits: boolean;
}

/**
 * A row of cards that moves on by itself, one card every few seconds, with large Previous and Next buttons below it,
 * so nobody has to swipe across cards full of links. It never moves under a hand:
 * - it waits while the mouse is over a card, a card has keyboard focus, a finger is on the row, the row is off screen
 *   or the tab is hidden;
 * - it stops for good once someone taps or clicks a card, swipes the row or uses Previous or Next;
 * - Pause stops it, Play starts it again;
 * - with reduced motion asked for in the device settings, it starts paused and every move is instant.
 * Which widths show the buttons is decided in CSS from the number of cards, so nothing shifts while the page loads.
 *
 * It can start with only some of the cards (`total` says how many there are in all). Then a placeholder card sits at
 * the end, and once the row is on screen and that placeholder comes within half a row of view, it asks for more with
 * `more.load`, the way a feed loads more posts as you near the bottom. If that fails, the placeholder offers Try again.
 */
export function CategoryCarousel({ children, label, total, more }: {
  children: ReactNode;
  label: string;
  /** Every card there is, when the row starts with only some of them. Sets the layout and "1–3 of 6". */
  total?: number;
  /** Set while there are cards still to load. */
  more?: { load: () => void; loading: boolean; failed: boolean };
}) {
  const slides = Children.toArray(children).filter(isValidElement);
  const loaded = slides.length;
  const count = Math.max(total ?? loaded, loaded);
  const regionRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const loadMore = useRef(more?.load);
  useEffect(() => { loadMore.current = more?.load; });
  // Cards are on their way, or will be once the end is near: the row waits at its end instead of going back to the start.
  const asking = Boolean(more && !more.failed);
  const hasMore = more !== undefined;
  const waiting = useRef(asking);
  useEffect(() => { waiting.current = asking; }, [asking]);
  const viewRef = useRef<View | null>(null);
  const lastInput = useRef(-Infinity);
  // The card the row is moving to, until it gets there. A second press during a move counts from here, so each press
  // moves exactly one card however slow the phone.
  const heading = useRef<number | null>(null);
  const reduced = useSyncExternalStore(subscribeReducedMotion, reducedMotionNow, reducedMotionOnServer);
  const [view, setView] = useState<View | null>(null);
  // The visitor's own choice (Pause, Play, the buttons, a tap or a swipe). Until they make one, the row moves unless
  // they asked for reduced motion.
  const [choice, setChoice] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [pageShown, setPageShown] = useState(true);
  const auto = choice ?? !reduced;
  const running = auto && onScreen && pageShown && !hovered && !focused && !touching && view !== null && !view.fits;

  const measure = useCallback(() => {
    const row = rowRef.current;
    const first = row?.firstElementChild as HTMLElement | null | undefined;
    if (!row || !first) return;
    const n = row.children.length;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const step = first.offsetWidth + gap;
    const max = row.scrollWidth - row.clientWidth;
    const perView = Math.max(1, Math.min(n, Math.round((row.clientWidth + gap) / step)));
    const atEnd = row.scrollLeft >= max - 2;
    const next: View = {
      first: atEnd ? Math.max(0, n - perView) : Math.min(n - 1, Math.round(row.scrollLeft / step)),
      slides: n, perView, atEnd, fits: max <= 2,
    };
    viewRef.current = next;
    if (heading.current !== null && next.first === Math.min(heading.current, Math.max(0, n - perView))) heading.current = null;
    setView((v) => (v && v.first === next.first && v.slides === next.slides && v.perView === next.perView && v.atEnd === next.atEnd && v.fits === next.fits ? v : next));
  }, []);

  const scrollToIndex = useCallback((i: number) => {
    const row = rowRef.current;
    const first = row?.firstElementChild as HTMLElement | null | undefined;
    const target = row?.children[i] as HTMLElement | undefined;
    if (!row || !first || !target) return;
    heading.current = i;
    row.scrollTo({ left: target.offsetLeft - first.offsetLeft, behavior: reduced ? "instant" : "smooth" });
  }, [reduced]);

  const move = (dir: 1 | -1) => {
    setChoice(false);
    const v = viewRef.current;
    if (v) scrollToIndex(Math.max(0, Math.min(Math.max(0, v.slides - v.perView), (heading.current ?? v.first) + dir)));
  };

  useEffect(() => {
    const row = rowRef.current;
    const region = regionRef.current;
    if (!row || !region) return;
    let frame = requestAnimationFrame(measure);
    const remeasure = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const onScroll = () => {
      remeasure();
      // A swipe, a trackpad or the arrow keys: the visitor has taken over. Timing the row's own smooth moves instead
      // fails on slow phones, where a move can take longer than expected.
      if (performance.now() - lastInput.current < USER_SCROLL_MS) { heading.current = null; setChoice(false); }
    };
    row.addEventListener("scroll", onScroll, { passive: true });
    const resize = new ResizeObserver(remeasure);
    resize.observe(row);
    const seen = new IntersectionObserver(([e]) => setOnScreen(Boolean(e?.isIntersecting)), { threshold: 0.35 });
    seen.observe(region);
    const onVisibility = () => setPageShown(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      row.removeEventListener("scroll", onScroll);
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [measure]);

  // New cards change how far the row scrolls, which neither a scroll nor a resize reports.
  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [loaded, hasMore, measure]);

  // Ask for more cards once the row is on screen and the placeholder is within half a row of view. A new observer
  // after each batch reports at once, so a wide screen that still shows the placeholder asks again.
  useEffect(() => {
    const row = rowRef.current;
    const placeholder = moreRef.current;
    if (!asking || !onScreen || !row || !placeholder) return;
    const near = new IntersectionObserver(([e]) => { if (e?.isIntersecting) loadMore.current?.(); }, { root: row, rootMargin: "0px 50% 0px 0px" });
    near.observe(placeholder);
    return () => near.disconnect();
  }, [asking, onScreen, loaded]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const v = viewRef.current;
      if (!v) return;
      if (!v.atEnd) scrollToIndex(v.first + 1);
      else if (!waiting.current) scrollToIndex(0);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [running, scrollToIndex]);

  const position = !view ? "" : view.perView > 1
    ? `${view.first + 1}–${Math.max(view.first + 1, Math.min(loaded, view.first + view.perView))} of ${count}`
    : `${view.first + 1} of ${count}`;
  // Card widths: one with the next peeking on phones, two from md, three from xl. Fewer cards than that fill the row
  // instead of leaving a gap, and the buttons show only where the cards don't all fit.
  const width = count === 1 ? "w-full"
    : count === 2 ? "w-[86%] sm:w-[70%] md:w-[calc((100%-1.5rem)/2)]"
    : "w-[86%] sm:w-[70%] md:w-[calc((100%-1.5rem)/2)] xl:w-[calc((100%-3rem)/3)]";
  const controls = count <= 1 ? "hidden" : count === 2 ? "md:hidden" : count === 3 ? "xl:hidden" : "";
  // surface-light keeps dark icons on the white buttons: the dark band (.page-hero) turns text-ink white.
  const round = "surface-light grid size-12 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-colors hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-40";

  return (
    <div ref={regionRef} role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        ref={rowRef}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHovered(true); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setHovered(false); }}
        onPointerDown={(e) => { if (e.pointerType !== "mouse") { lastInput.current = performance.now(); setTouching(true); } }}
        onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) lastInput.current = performance.now(); }}
        onKeyDown={() => { lastInput.current = performance.now(); }}
        // A tap or click ends in pointerup. Scrolling the page with a finger on the row ends in pointercancel
        // instead, and then the row carries on.
        onPointerUp={() => { setTouching(false); setChoice(false); }}
        onPointerCancel={() => setTouching(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false); }}
        className="relative -mx-1 -my-2 flex snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto overscroll-x-contain px-1 py-2 sm:gap-6 [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, i) => (
          <div key={slide.key ?? i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}
            className={cn("shrink-0 snap-start", width)}>
            {slide}
          </div>
        ))}
        {more && (
          <div ref={moreRef} className={cn("shrink-0 snap-start", width)} aria-hidden={!more.failed || undefined}>
            {more.failed ? <TryAgainCard onRetry={more.load} /> : <CardSkeleton />}
          </div>
        )}
      </div>
      <p className="sr-only" role="status">{more?.loading ? "Loading more vehicle types" : ""}</p>

      <div className={cn("mt-6 flex items-center justify-between gap-3", controls)}>
        <p className="text-base font-medium text-white/80 tabular-nums" aria-live={running ? "off" : "polite"}>{position}</p>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setChoice(!auto)}
            className="inline-flex h-12 min-w-26 items-center justify-center gap-2 rounded-full bg-white/[0.07] px-4 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur transition-colors hover:bg-white/15">
            {auto ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {auto ? "Pause" : "Play"}
          </button>
          <button type="button" aria-label="Previous vehicle type" disabled={!view || view.first === 0} onClick={() => move(-1)} className={round}>
            <ChevronLeft className="size-6" aria-hidden />
          </button>
          <button type="button" aria-label="Next vehicle type" disabled={!view || view.atEnd} onClick={() => move(1)} className={round}>
            <ChevronRight className="size-6" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Stands in for the next card while it loads: the card's shape in grey, pulsing unless motion is reduced. */
function CardSkeleton() {
  const bar = "rounded-lg bg-surface motion-safe:animate-pulse";
  return (
    <div className="surface-light flex h-full min-h-96 flex-col rounded-3xl bg-white p-2 ring-1 ring-black/5">
      <div className={cn(bar, "aspect-[16/10] rounded-[1.25rem]")} />
      <div className="flex flex-1 flex-col gap-4 px-3 pt-5 pb-3 sm:px-4 sm:pt-6 sm:pb-4">
        <div className={cn(bar, "h-7 w-2/3")} />
        <div className={cn(bar, "h-4 w-full")} />
        <div className={cn(bar, "h-20 rounded-2xl")} />
        <div className={cn(bar, "mt-auto h-11 rounded-xl")} />
      </div>
    </div>
  );
}

function TryAgainCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="surface-light flex h-full min-h-96 flex-col items-center justify-center gap-4 rounded-3xl bg-white p-6 text-center ring-1 ring-black/5">
      <p className="text-base font-semibold text-ink">Couldn&apos;t load more vehicle types</p>
      <button type="button" onClick={onRetry}
        className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-600">
        <RotateCw className="size-4" aria-hidden /> Try again
      </button>
    </div>
  );
}
