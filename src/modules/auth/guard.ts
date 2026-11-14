import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminConfig } from "./credentials";
import { ADMIN_COOKIE, verifySession } from "./session";

export interface AdminIdentity {
  /** Env-defined admin has no database user row, so actor ids are stored as null (email is kept in audit logs). */
  id: string | null;
  email: string;
  role: "owner" | "admin" | "editor";
}

export class AuthError extends Error {
  constructor(public code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(code);
  }
}

/**
 * Resolve the current admin from the signed session cookie. The cookie must be validly signed with
 * the session secret, unexpired, and for the email currently in ADMIN_EMAIL (changing it logs everyone out).
 */
export const getAdmin = cache(async (): Promise<AdminIdentity> => {
  const cfg = adminConfig();
  if (!cfg.configured || !cfg.email) throw new AuthError("UNAUTHENTICATED");
  const session = verifySession((await cookies()).get(ADMIN_COOKIE)?.value, cfg.sessionSecret);
  if (!session) throw new AuthError("UNAUTHENTICATED");
  if (session.email !== cfg.email) throw new AuthError("FORBIDDEN");
  return { id: null, email: session.email, role: "owner" };
});

const RANK = { editor: 1, admin: 2, owner: 3 } as const;

/** Use at the top of every admin page, server action and route handler. */
export async function requireAdmin(minRole: AdminIdentity["role"] = "editor"): Promise<AdminIdentity> {
  try {
    const admin = await getAdmin();
    if (RANK[admin.role] < RANK[minRole]) throw new AuthError("FORBIDDEN");
    return admin;
  } catch (e) {
    if (e instanceof AuthError) {
      if (e.code === "UNAUTHENTICATED") redirect("/admin/login");
      redirect("/admin/login?error=forbidden");
    }
    throw e;
  }
}
