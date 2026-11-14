"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const START_EVENT = "nav-progress:start";

/** Start the top bar from code (router.push / replace). It completes when the URL changes. */
export function startNavigationProgress(href?: string) {
  if (typeof window === "undefined") return;
  if (href && new URL(href, location.href).href === location.href) return; // same URL never "arrives"
  window.dispatchEvent(new Event(START_EVENT));
}

/**
 * Top progress bar for every in-app navigation: link clicks, GET form submits, back/forward and code-driven
 * router calls. It starts on interaction, trickles towards 90% and completes when the new URL has rendered.
 * While it runs the cursor shows "progress", so a click never looks ignored.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = `${pathname}?${search}`;
  const last = useRef(url);

  const clearTimers = () => {
    if (timer.current) clearInterval(timer.current);
    if (safety.current) clearTimeout(safety.current);
    timer.current = null;
    safety.current = null;
  };

  const finish = () => {
    clearTimers();
    document.documentElement.classList.remove("nav-pending");
    setProgress(100);
    setTimeout(() => { setVisible(false); setProgress(0); }, 250);
  };

  const start = () => {
    if (timer.current) return;
    setVisible(true);
    setProgress(12);
    document.documentElement.classList.add("nav-pending");
    timer.current = setInterval(() => setProgress((p) => (p < 90 ? p + (90 - p) * 0.08 : p)), 200);
    safety.current = setTimeout(finish, 15_000); // never leave the bar hanging
  };

  // Finish when the URL actually changes.
  useEffect(() => {
    if (last.current === url) return;
    last.current = url;
    finish();
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Capture phase, and no defaultPrevented check: React's root listener on `document` runs first in the bubble
    // phase, and next/link always calls preventDefault() to navigate client-side, so a bubble listener never fired.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const next = new URL(href, location.href);
      if (next.origin !== location.origin || next.href === location.href) return;
      if (next.pathname === location.pathname && next.search === location.search) return; // hash-only jump
      if (next.pathname.startsWith("/api/")) return; // file downloads
      start();
    };
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (!e.defaultPrevented && (f.method || "get").toLowerCase() === "get") start();
    };
    const onPop = () => start();
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("popstate", onPop);
    window.addEventListener(START_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener(START_EVENT, start);
      clearTimers();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className="h-full rounded-r-full bg-gradient-to-r from-brand-500 via-sky-400 to-amber-400 shadow-[0_0_10px_rgb(59_130_246/0.7)] transition-[width,opacity] duration-200 ease-out"
        style={{ width: `${progress}%`, opacity: visible ? 1 : 0 }}
      />
    </div>
  );
}
