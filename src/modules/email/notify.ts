import "server-only";
import { env } from "@/lib/env";

/**
 * Where new-enquiry and new-booking alerts go: ADMIN_NOTIFY_EMAIL, or the owner's sign-in email (ADMIN_EMAIL) when
 * that isn't set. Before this fallback an empty ADMIN_NOTIFY_EMAIL meant the owner silently got no alerts.
 */
export function ownerNotifyEmail(): string | null {
  const candidates = [env.ADMIN_NOTIFY_EMAIL, process.env.ADMIN_EMAIL];
  for (const c of candidates) {
    const v = c?.trim();
    if (v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return v;
  }
  return null;
}
