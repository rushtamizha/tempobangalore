import type { Journey } from "./schemas";

// Journey <-> URL-safe string so searches persist across steps, reloads and shared links.
export function encodeJourney(j: Journey): string {
  const json = JSON.stringify(j);
  const b64 = typeof window === "undefined" ? Buffer.from(json, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeJourney(s: string | undefined | null): unknown {
  if (!s || s.length > 4000) return null;
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof window === "undefined" ? Buffer.from(b64, "base64").toString("utf8") : decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json);
  } catch {
    return null;
  }
}
