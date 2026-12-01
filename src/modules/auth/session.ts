import { createHmac, timingSafeEqual } from "node:crypto";

// Stateless signed admin session: base64url(JSON payload) + "." + HMAC-SHA256. Kept in an HttpOnly cookie.
export { ADMIN_COOKIE, LEGACY_ADMIN_COOKIE, SESSION_SECONDS } from "./cookie";

export interface SessionPayload {
  email: string;
  mfa: boolean;
  iat: number;
  exp: number;
  /** Staff login id. Absent for the owner login from ADMIN_EMAIL. */
  sid?: string;
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

export function signSession(p: SessionPayload, secret: string): string {
  const body = b64(JSON.stringify(p));
  return `${body}.${sign(body, secret)}`;
}

export function verifySession(token: string | undefined, secret: string, now = Date.now()): SessionPayload | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = sign(body, secret);
  if (expected.length !== mac.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (typeof p.email !== "string" || typeof p.exp !== "number" || p.exp * 1000 <= now) return null;
    return p;
  } catch {
    return null;
  }
}
