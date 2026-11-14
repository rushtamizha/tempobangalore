import { beforeEach, describe, expect, it, vi } from "vitest";
import { scryptSync } from "node:crypto";

// --- mocks for Next.js ---------------------------------------------------------------
const redirect = vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`); });
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined) }) }));

const SECRET = "x".repeat(40);
const env: Record<string, string | undefined> = {};
vi.mock("@/lib/env", () => ({ env }));

const { requireAdmin } = await import("@/modules/auth/guard");
const { passwordMatches, emailMatches, adminConfig } = await import("@/modules/auth/credentials");
const { signSession, verifySession, ADMIN_COOKIE } = await import("@/modules/auth/session");
const { lockoutSeconds } = await import("@/modules/auth/lockout");
const { throttleWait, recordFailure, clearFailures } = await import("@/modules/auth/throttle");

const t = () => Math.floor(Date.now() / 1000);
const session = (p: Partial<{ email: string; mfa: boolean; exp: number }> = {}) =>
  signSession({ email: "owner@ttbooking.in", mfa: true, iat: t(), exp: t() + 3600, ...p }, SECRET);

describe("env admin authentication", () => {
  beforeEach(() => {
    jar.clear();
    Object.assign(env, {
      ADMIN_EMAIL: "owner@ttbooking.in", ADMIN_PASSWORD: "correct horse battery", ADMIN_PASSWORD_HASH: undefined,
      ADMIN_SESSION_SECRET: SECRET,
    });
  });

  it("allows a valid, MFA-verified session", async () => {
    jar.set(ADMIN_COOKIE, session());
    await expect(requireAdmin()).resolves.toMatchObject({ email: "owner@ttbooking.in", role: "owner", id: null });
  });

  it("rejects missing, forged, wrongly signed, expired or other-email sessions", async () => {
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/admin/login");
    jar.set(ADMIN_COOKIE, session() + "x");
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/admin/login");
    jar.set(ADMIN_COOKIE, signSession({ email: "owner@ttbooking.in", mfa: true, iat: 0, exp: t() + 3600 }, "y".repeat(40)));
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/admin/login");
    jar.set(ADMIN_COOKIE, session({ exp: t() - 1 }));
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/admin/login");
    jar.set(ADMIN_COOKIE, session({ email: "old@ttbooking.in" }));
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/admin/login?error=forbidden");
  });

  it("checks plain and hashed passwords and the email", () => {
    expect(passwordMatches("correct horse battery")).toBe(true);
    expect(passwordMatches("wrong")).toBe(false);
    const salt = Buffer.from("0123456789abcdef");
    env.ADMIN_PASSWORD = undefined;
    env.ADMIN_PASSWORD_HASH = ["scrypt", salt.toString("base64url"), scryptSync("hashed pass 123", salt, 32).toString("base64url")].join(":");
    expect(passwordMatches("hashed pass 123")).toBe(true);
    expect(passwordMatches("correct horse battery")).toBe(false);
    expect(emailMatches(" Owner@TTBooking.in ", "owner@ttbooking.in")).toBe(true);
    expect(emailMatches("other@ttbooking.in", "owner@ttbooking.in")).toBe(false);
  });

  it("needs only ADMIN_EMAIL and ADMIN_PASSWORD; derives a signing key when no session secret is set", () => {
    env.ADMIN_SESSION_SECRET = undefined;
    expect(adminConfig()).toMatchObject({ configured: true, missing: [] });
    expect(adminConfig().sessionSecret.length).toBeGreaterThanOrEqual(32);
    env.ADMIN_PASSWORD = undefined;
    expect(adminConfig()).toMatchObject({ configured: false, missing: ["ADMIN_PASSWORD"] });
  });

  it("session tokens are tamper-evident", () => {
    const tok = session();
    expect(verifySession(tok, SECRET)?.email).toBe("owner@ttbooking.in");
    const [body, mac] = tok.split(".");
    const forged = Buffer.from(JSON.stringify({ email: "x@y.z", mfa: true, iat: 0, exp: 9e9 })).toString("base64url");
    expect(verifySession(`${forged}.${mac}`, SECRET)).toBeNull();
    expect(verifySession(`${body}.`, SECRET)).toBeNull();
  });

});

describe("login lockout", () => {
  it("allows 5 free attempts then backs off exponentially", () => {
    const last = new Date("2026-11-03T10:00:00Z");
    expect(lockoutSeconds(4, last, last)).toBe(0);
    expect(lockoutSeconds(5, last, last)).toBe(30);
    expect(lockoutSeconds(7, last, last)).toBe(120);
    expect(lockoutSeconds(30, last, last)).toBe(3600);
    expect(lockoutSeconds(5, last, new Date(last.getTime() + 31_000))).toBe(0);
  });

  it("throttles repeated failures per key and clears on success", () => {
    const keys = ["ip:test", "email:test"];
    for (let i = 0; i < 5; i++) recordFailure(keys);
    expect(throttleWait(keys)).toBeGreaterThan(0);
    clearFailures(keys);
    expect(throttleWait(keys)).toBe(0);
  });
});
