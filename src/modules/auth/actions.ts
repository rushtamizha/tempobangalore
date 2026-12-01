"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { requestMeta } from "@/lib/security/request";
import { audit } from "@/modules/admin/audit";
import { serviceClient } from "@/lib/supabase/admin";
import { adminConfig, emailMatches, hashMatches, passwordMatches } from "./credentials";
import { ADMIN_COOKIE, LEGACY_ADMIN_COOKIE, SESSION_SECONDS, signSession } from "./session";
import { clearFailures, recordFailure, throttleWait } from "./throttle";

export type State = { error?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(1).max(200),
});

const GENERIC = "Invalid email or password";
const cookieOpts = (maxAge: number) => ({
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge,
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

  // Evaluate both owner checks every time so response time doesn't reveal which one failed.
  const okEmail = emailMatches(email, cfg.email);
  const okPassword = passwordMatches(password);
  let staffId: string | undefined;
  if (!okEmail || !okPassword) {
    // Not the owner: try a staff login added under System → Staff.
    const staff = isSupabaseConfigured
      ? (await serviceClient().from("staff_users").select("id, password_hash, is_active").eq("email", email).maybeSingle()).data
      : null;
    if (!staff?.is_active || !hashMatches(password, staff.password_hash)) {
      recordFailure(keys);
      return { error: GENERIC };
    }
    staffId = staff.id;
    await serviceClient().from("staff_users").update({ last_login_at: new Date().toISOString() }).eq("id", staff.id);
  }
  clearFailures(keys);

  const t = now();
  const sessionEmail = staffId ? email : cfg.email!;
  (await cookies()).delete({ name: LEGACY_ADMIN_COOKIE, path: "/admin" });
  (await cookies()).set(ADMIN_COOKIE, signSession({ email: sessionEmail, mfa: true, iat: t, exp: t + SESSION_SECONDS, ...(staffId ? { sid: staffId } : {}) }, cfg.sessionSecret), cookieOpts(SESSION_SECONDS));
  await logSignIn(sessionEmail);
  redirect("/admin");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete({ name: ADMIN_COOKIE, path: "/" });
  jar.delete({ name: LEGACY_ADMIN_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

async function logSignIn(email: string) {
  // Audit trail lives in Supabase; sign-in itself never depends on it.
  if (isSupabaseConfigured) await audit({ id: null, email }, "login", "admin_session", null, null).catch(() => {});
}
