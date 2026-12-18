"use client";

import { useEffect } from "react";
import { contactKind, type ContactKind } from "@/modules/analytics/contact-links";

/** Where this visitor came from, kept in the browser for 30 days (the privacy policy says so). */
const SOURCE_KEY = "tt-source";
const KEEP_MS = 30 * 86_400_000;

type Saved = { ref?: string; us?: string; um?: string; uc?: string; g?: true; f?: true; landing: string; at: number };

const short = (v: string | null, max: number) => (v ? v.slice(0, max) : undefined);

/** The page that linked here, when it is another website or an app. Only its address without the query is kept. */
function outsideReferrer(): string | undefined {
  const r = document.referrer;
  if (!r) return undefined;
  if (r.startsWith("android-app://")) return r.slice(0, 300);
  try {
    const u = new URL(r);
    const bare = (h: string) => h.replace(/^www\./, "");
    return bare(u.hostname) === bare(location.hostname) ? undefined : `${u.origin}${u.pathname}`.slice(0, 300);
  } catch {
    return undefined;
  }
}

/**
 * On the page the visitor landed on: save the site or ad that sent them. A page reached from this website, or one
 * that says nothing about where it came from, keeps what was saved before, so a visitor who first came from Google
 * and comes back by typing the address still counts as Google.
 */
function rememberSource() {
  try {
    const q = new URLSearchParams(location.search);
    const saved: Saved = {
      ref: outsideReferrer(),
      us: short(q.get("utm_source"), 100), um: short(q.get("utm_medium"), 100), uc: short(q.get("utm_campaign"), 150),
      ...((q.has("gclid") || q.has("gbraid") || q.has("wbraid")) && { g: true as const }),
      ...(q.has("fbclid") && { f: true as const }),
      landing: location.pathname.slice(0, 300), at: Date.now(),
    };
    if (saved.ref || saved.us || saved.g || saved.f) localStorage.setItem(SOURCE_KEY, JSON.stringify(saved));
  } catch {
    // Storage is blocked: presses still count, as Direct.
  }
}

function savedSource(): Partial<Saved> {
  try {
    const s = JSON.parse(localStorage.getItem(SOURCE_KEY) ?? "null") as Saved | null;
    return s && Date.now() - s.at < KEEP_MS ? s : {};
  } catch {
    return {};
  }
}

function report(kind: ContactKind) {
  const s = savedSource();
  const body = JSON.stringify({
    kind, page: location.pathname.slice(0, 300), landing: s.landing, ref: s.ref, us: s.us, um: s.um, uc: s.uc, g: s.g, f: s.f,
  });
  const url = "/api/track/contact";
  // sendBeacon still goes out when the press opens the phone's dialer or WhatsApp and the page goes away.
  const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }));
  if (!sent) void fetch(url, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
}

/**
 * Counts presses on every Call (tel:) and WhatsApp link on the website, for Admin → Call & WhatsApp clicks. One
 * listener for the whole page, so new buttons are counted without changes. The server counts each visitor once per
 * button; this only skips repeats within the same visit.
 */
export function ContactClickTracker() {
  useEffect(() => {
    rememberSource();
    const reported = new Set<ContactKind>();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const kind = contactKind(link.href);
      if (!kind || reported.has(kind)) return;
      reported.add(kind);
      report(kind);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
