import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Admin login = ADMIN_EMAIL + ADMIN_PASSWORD from the environment (server-only), nothing else to set up.
 * ADMIN_SESSION_SECRET is optional; without it the cookie-signing key is derived from the credentials,
 * so changing the email or password also signs out every existing session.
 */
export function adminConfig() {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD ?? env.ADMIN_PASSWORD_HASH;
  const missing = [!email && "ADMIN_EMAIL", !password && "ADMIN_PASSWORD"].filter(Boolean) as string[];
  const sessionSecret = env.ADMIN_SESSION_SECRET && env.ADMIN_SESSION_SECRET.length >= 32
    ? env.ADMIN_SESSION_SECRET
    : createHash("sha256").update(`tib-admin-session|${email}|${password}`).digest("base64url");
  return { email, sessionSecret, configured: missing.length === 0, missing };
}

/**
 * Constant-time password check. The scrypt ADMIN_PASSWORD_HASH wins when set, so the plain ADMIN_PASSWORD
 * can be deleted from the environment; the plain value is only a fallback for quick local setups.
 */
export function passwordMatches(input: string): boolean {
  if (env.ADMIN_PASSWORD_HASH) return hashMatches(input, env.ADMIN_PASSWORD_HASH);
  if (!env.ADMIN_PASSWORD) return false;
  // Hash both sides so lengths match and timing doesn't leak the password length.
  return timingSafeEqual(scryptSync(input, "tib-cmp", 32), scryptSync(env.ADMIN_PASSWORD, "tib-cmp", 32));
}

export function emailMatches(input: string, configured: string | undefined): boolean {
  if (!configured) return false;
  const a = Buffer.from(input.trim().toLowerCase().padEnd(254));
  const b = Buffer.from(configured.padEnd(254));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Hash a password as "scrypt:<salt>:<hash>" (":" not "$", because Next.js expands "$NAME" inside .env values). */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("base64url")}:${scryptSync(password, salt, 32).toString("base64url")}`;
}

/** Constant-time check of a password against a stored scrypt hash. */
export function hashMatches(input: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split(/[:$]/);
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(scryptSync(input, Buffer.from(salt, "base64url"), expected.length), expected);
}
