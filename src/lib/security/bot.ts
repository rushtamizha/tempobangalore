import "server-only";
import { env } from "@/lib/env";

/**
 * Lightweight bot protection: honeypot + minimum fill time + optional Cloudflare Turnstile.
 * Returns an error message when the submission looks automated.
 */
export async function checkBot(form: { website?: string; startedAt?: number; turnstileToken?: string }, ip: string | null) {
  if (form.website) return "Submission rejected";
  if (form.startedAt && Date.now() - form.startedAt < 2500) return "Please take a moment to review the form";
  if (env.TURNSTILE_SECRET_KEY) {
    if (!form.turnstileToken) return "Please complete the verification";
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: form.turnstileToken, ...(ip ? { remoteip: ip } : {}) }),
    }).then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }));
    if (!res.success) return "Verification failed, please retry";
  }
  return null;
}
