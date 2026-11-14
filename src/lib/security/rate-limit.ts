import "server-only";
import { serviceClient } from "@/lib/supabase/admin";

/**
 * Fixed-window rate limiter backed by Postgres (works across serverless instances). Fails closed by default;
 * `failOpen` lets the request through when the database can't be reached (used for admin sign-in, which must
 * keep working during a database outage).
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, opts: { failOpen?: boolean } = {}): Promise<boolean> {
  const { data, error } = await serviceClient().rpc("rate_limit_hit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit error", error.message);
    return Boolean(opts.failOpen);
  }
  return data === true;
}
