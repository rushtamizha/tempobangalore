import "server-only";
import { LOCKOUT, lockoutSeconds } from "./lockout";

// Per-instance login throttle (no database needed). Keyed by IP and by email so neither can be brute-forced.
const fails = new Map<string, { count: number; last: number; first: number }>();

export function throttleWait(keys: string[], now = Date.now()): number {
  let wait = 0;
  for (const k of keys) {
    const f = fails.get(k);
    if (!f) continue;
    if (now - f.first > LOCKOUT.windowMinutes * 60_000) { fails.delete(k); continue; }
    wait = Math.max(wait, lockoutSeconds(f.count, new Date(f.last), new Date(now)));
  }
  return wait;
}

export function recordFailure(keys: string[], now = Date.now()) {
  for (const k of keys) {
    const f = fails.get(k);
    if (!f || now - f.first > LOCKOUT.windowMinutes * 60_000) fails.set(k, { count: 1, last: now, first: now });
    else { f.count += 1; f.last = now; }
  }
  if (fails.size > 10_000) fails.clear(); // memory guard against key flooding
}

export function clearFailures(keys: string[]) {
  for (const k of keys) fails.delete(k);
}
