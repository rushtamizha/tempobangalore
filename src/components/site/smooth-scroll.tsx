"use client";
import "lenis/dist/lenis.css";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Clearance for the sticky header when landing on an anchored section. */
const HEADER_OFFSET = 80;

/** Lenis smooth scrolling for the public site. Skipped for reduced-motion users; admin keeps native scroll. */
export function SmoothScroll() {
  const lenis = useRef<Lenis | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = new Lenis({ lerp: 0.1, anchors: { offset: -HEADER_OFFSET }, autoRaf: true });
    lenis.current = l;
    return () => {
      l.destroy();
      lenis.current = null;
    };
  }, []);

  // New page → start at the top immediately instead of easing from the old position.
  // Hash links (e.g. /fleet/tempo-traveller#tariff) land on their section instead. The section may still be
  // behind the route's loading state or streaming in hidden, so wait until it is rendered rather than relying on
  // the one-shot browser/Next hash scroll. Give up after a few seconds, or once the visitor scrolls themselves.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) {
      lenis.current?.scrollTo(0, { immediate: true });
      return;
    }
    const deadline = performance.now() + 6000;
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const seek = () => {
      const el = document.getElementById(id);
      if (!el?.getClientRects().length) {
        if (performance.now() < deadline) frame = requestAnimationFrame(seek);
        return;
      }
      if (lenis.current) lenis.current.scrollTo(el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET, { immediate: true });
      else el.scrollIntoView(); // native scroll honours the target's scroll-margin
    };
    const userScroll = ["wheel", "touchstart", "keydown"] as const;
    userScroll.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    seek();
    return () => {
      stop();
      userScroll.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [pathname]);

  return null;
}
