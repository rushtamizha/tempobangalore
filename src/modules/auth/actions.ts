"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { requestMeta } from "@/lib/security/request";
import { audit } from "@/modules/admin/audit";
import { adminConfig, emailMatches, passwordMatches } from "./credentials";
import { ADMIN_COOKIE, SESSION_SECONDS, signSession } from "./session";
import { clearFailures, recordFailure, throttleWait } from "./throttle";

export type State = { error?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(1).max(200),
});

const GENERIC = "Invalid email or password";
const cookieOpts = (maxAge: number) => ({
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/admin", maxAge,
});
const now = () => Math.floor(Date.now() / 1000);

export async function loginAction(_: State, form: FormData): Promise<State> {
  const cfg = adminConfig();
  if (!cfg.configured) return { error: `Admin sign-in is not configured. Missing in .env: ${cfg.missing.join(", ")}` };
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: GENERIC };
  const { email, password } = parsed.data;
  const { ip } = await requestMeta();
  const keys = [`ip:${ip ?? "unknown"}`, `email:${email}`];

  const wait = throttleWait(keys);
  if (wait > 0) return { error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} minute(s).` };
  // The in-memory throttle is per server instance; this shared limit holds across all of them.
  if (isSupabaseConfigured && !(await rateLimit(`login:${ip ?? "unknown"}`, 10, 900, { failOpen: true }))) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }

  // Evaluate both checks every time so response time doesn't reveal which one failed.
  const okEmail = emailMatches(email, cfg.email);
  const okPassword = passwordMatches(password);
  if (!okEmail || !okPassword) {
    recordFailure(keys);
    return { error: GENERIC };
  }
  clearFailures(keys);

  const t = now();
  (await cookies()).set(ADMIN_COOKIE, signSession({ email: cfg.email!, mfa: true, iat: t, exp: t + SESSION_SECONDS }, cfg.sessionSecret), cookieOpts(SESSION_SECONDS));
  await logSignIn(cfg.email!);
  redirect("/admin");
}

export async function logoutAction() {
  (await cookies()).delete({ name: ADMIN_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

async function logSignIn(email: string) {
  // Audit trail lives in Supabase; sign-in itself never depends on it.
  if (isSupabaseConfigured) await audit({ id: null, email }, "login", "admin_session", null, null).catch(() => {});
}
