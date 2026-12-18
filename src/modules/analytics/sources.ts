/**
 * Where a website visit came from, and the visitor's town and device, in words for Admin → Call & WhatsApp clicks.
 * Pure functions, so the rules are tested without a browser.
 */

/** What the browser saw on the first page of the visit: the page that linked here and the tags in the address. */
export type Touch = {
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  /** Google Ads adds gclid (gbraid or wbraid on iPhones) to the address of every ad click. */
  gclid?: boolean;
  /** Facebook and Instagram add fbclid to links people tap in their apps, from ads and from posts alike. */
  fbclid?: boolean;
};

export type Source = { source: string; campaign: string | null; referrerHost: string | null };

const clip = (v: string | null | undefined, max: number) => {
  const t = (v ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

/** utm_source values that people type in different ways, with their proper names. */
const SOURCE_NAMES: Record<string, string> = {
  google: "Google", bing: "Bing", facebook: "Facebook", fb: "Facebook", meta: "Facebook", instagram: "Instagram", ig: "Instagram",
  youtube: "YouTube", whatsapp: "WhatsApp", wa: "WhatsApp", linkedin: "LinkedIn", twitter: "X (Twitter)", x: "X (Twitter)",
  gmb: "Google Business Profile", gbp: "Google Business Profile", justdial: "Justdial", email: "Email", newsletter: "Email",
  telegram: "Telegram",
};
const PAID = /^(cpc|ppc|paid|paid[-_ ]?social|paid[-_ ]?search|cpm|display|ads?)$/;

/** Referring sites, checked in order, so Gmail and Google Maps come before Google search. */
const SITES: [RegExp, string][] = [
  [/^mail\.google\.com$/, "Gmail"],
  [/^gemini\.google\.com$/, "Gemini"],
  [/^maps\.google\.[a-z.]+$/, "Google Maps"],
  [/(^|\.)google\.[a-z.]+$/, "Google search"],
  [/(^|\.)bing\.com$/, "Bing search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.com$/, "Yahoo search"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/^(t\.co|twitter\.com|x\.com)$/, "X (Twitter)"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/, "Telegram"],
  [/(^|\.)justdial\.com$/, "Justdial"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
];

/** Android apps send android-app://<app> as the referrer when they open a link. */
const APPS: Record<string, string> = {
  "com.google.android.googlequicksearchbox": "Google search", "com.google.android.gm": "Gmail",
  "com.google.android.apps.maps": "Google Maps", "com.instagram.android": "Instagram", "com.facebook.katana": "Facebook",
  "com.facebook.orca": "Facebook", "com.whatsapp": "WhatsApp", "com.whatsapp.w4b": "WhatsApp",
  "com.google.android.youtube": "YouTube", "com.linkedin.android": "LinkedIn", "org.telegram.messenger": "Telegram",
};

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

/** The referring site in words, or null when there is none or it is this website itself. */
function referrerOf(referrer: string | null | undefined, ownHost: string): { host: string; label: string } | null {
  const r = (referrer ?? "").trim();
  if (!r) return null;
  if (r.startsWith("android-app://")) {
    const app = r.slice("android-app://".length).split("/")[0]!.slice(0, 120);
    return app ? { host: app, label: APPS[app] ?? "An Android app" } : null;
  }
  let u: URL;
  try {
    u = new URL(r);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = bareHost(u.hostname).slice(0, 120);
  if (!host || (ownHost && host === bareHost(ownHost.split(":")[0]!))) return null;
  // Google Maps links can come from google.com/maps as well as maps.google.com.
  if (/(^|\.)google\.[a-z.]+$/.test(host) && u.pathname.startsWith("/maps")) return { host, label: "Google Maps" };
  return { host, label: SITES.find(([re]) => re.test(host))?.[1] ?? host };
}

/**
 * Where the visit came from. An ad tag beats the referring site, and a utm_source the owner put on a link beats both.
 * No referrer and no tags is Direct: the address was typed, saved, or opened from an app that doesn't say.
 */
export function classifySource(t: Touch, ownHost = ""): Source {
  const campaign = clip(t.utmCampaign, 120);
  const ref = referrerOf(t.referrer, ownHost);
  const referrerHost = ref?.host ?? null;
  if (t.gclid) return { source: "Google Ads", campaign, referrerHost };
  const utm = clip(t.utmSource, 60);
  if (utm) {
    const name = SOURCE_NAMES[utm.toLowerCase()] ?? utm;
    const paid = PAID.test((t.utmMedium ?? "").trim().toLowerCase());
    return { source: paid && !/ ads$/i.test(name) ? `${name} Ads` : name, campaign, referrerHost };
  }
  if (ref) return { source: ref.label, campaign, referrerHost };
  if (t.fbclid) return { source: "Facebook or Instagram", campaign, referrerHost };
  return { source: "Direct", campaign, referrerHost };
}

export type Device = "phone" | "tablet" | "computer";
export const DEVICE_LABEL: Record<Device, string> = { phone: "Phone", tablet: "Tablet", computer: "Computer" };

/** Phone, tablet or computer, from the browser's description of itself. iPads that describe themselves as a Mac count as computers. */
export function deviceOf(userAgent: string): Device {
  const ua = userAgent || "";
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone|Opera Mini/i.test(ua)) return "phone";
  return "computer";
}

/** Search engines, link previews and test tools: they don't call anyone, so their presses aren't counted. */
export function isBot(userAgent: string) {
  return !userAgent || /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|monitor|python|curl|wget|httpclient/i.test(userAgent);
}

/** ISO 3166-2:IN codes as the host reports them, old codes kept beside the 2023 ones. */
const IN_STATES: Record<string, string> = {
  AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CH: "Chandigarh",
  CT: "Chhattisgarh", CG: "Chhattisgarh", DH: "Dadra and Nagar Haveli and Daman and Diu", DN: "Dadra and Nagar Haveli and Daman and Diu",
  DD: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi", GA: "Goa", GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh",
  JK: "Jammu and Kashmir", JH: "Jharkhand", KA: "Karnataka", KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MP: "Madhya Pradesh",
  MH: "Maharashtra", MN: "Manipur", ML: "Meghalaya", MZ: "Mizoram", NL: "Nagaland", OR: "Odisha", OD: "Odisha", PY: "Puducherry",
  PB: "Punjab", RJ: "Rajasthan", SK: "Sikkim", TN: "Tamil Nadu", TG: "Telangana", TS: "Telangana", TR: "Tripura", UP: "Uttar Pradesh",
  UT: "Uttarakhand", UK: "Uttarakhand", WB: "West Bengal",
};

/** Town, state and country from the headers Vercel adds to each request. Empty when the site runs elsewhere. */
export function placeFromHeaders(h: Headers): { city: string | null; region: string | null; country: string | null } {
  const raw = h.get("x-vercel-ip-city") ?? "";
  let city = raw;
  try {
    city = decodeURIComponent(raw);
  } catch {
    // Not encoded after all: keep it as it came.
  }
  const country = (h.get("x-vercel-ip-country") ?? "").toUpperCase();
  const code = (h.get("x-vercel-ip-country-region") ?? "").toUpperCase();
  const okCountry = /^[A-Z]{2}$/.test(country) ? country : null;
  return {
    city: clip(city, 80),
    region: okCountry === "IN" ? IN_STATES[code] ?? clip(code, 80) : clip(code, 80),
    country: okCountry,
  };
}

/** "Bengaluru, Karnataka", "Dubai, AE", or null when the host couldn't tell. */
export function placeLabel(p: { city: string | null; region: string | null; country: string | null }) {
  const parts = [p.city, p.country === "IN" ? p.region : p.country].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
