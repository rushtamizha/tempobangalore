import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { serviceClient } from "@/lib/supabase/admin";
import { adminConfig } from "./credentials";
import { can, isRole, type Permission, type Role } from "./permissions";
import { ADMIN_COOKIE, LEGACY_ADMIN_COOKIE, verifySession } from "./session";

export interface AdminIdentity {
  /** staff_users id, or null for the owner login from ADMIN_EMAIL. */
  id: string | null;
  email: string;
  name: string;
  role: Role;
}

export class AuthError extends Error {
  /** REVOKED: the cookie is genuine but its login no longer exists or was switched off. */
  constructor(public code: "UNAUTHENTICATED" | "REVOKED" | "FORBIDDEN") {
    super(code);
  }
}

/**
 * Resolve the current admin from the signed session cookie. The owner login must match ADMIN_EMAIL; staff logins
 * are re-read from staff_users on every request, so deactivating someone or changing their role applies at once.
 */
export const getAdmin = cache(async (): Promise<AdminIdentity> => {
  const cfg = adminConfig();
  if (!cfg.configured || !cfg.email) throw new AuthError("UNAUTHENTICATED");
  const jar = await cookies();
  const session = verifySession((jar.get(ADMIN_COOKIE) ?? jar.get(LEGACY_ADMIN_COOKIE))?.value, cfg.sessionSecret);
  if (!session) throw new AuthError("UNAUTHENTICATED");

  if (!session.sid) {
    if (session.email !== cfg.email) throw new AuthError("REVOKED");
    return { id: null, email: session.email, name: "Owner", role: "owner" };
  }

  const { data: staff } = await serviceClient()
    .from("staff_users")
    .select("id, email, full_name, role, is_active")
    .eq("id", session.sid)
    .maybeSingle();
  if (!staff || !staff.is_active || String(staff.email).toLowerCase() !== session.email || !isRole(staff.role)) {
    throw new AuthError("REVOKED");
  }
  return { id: staff.id, email: session.email, name: staff.full_name, role: staff.role };
});

/**
 * Use at the top of every admin page, server action and route handler. Without a permission any signed-in staff
 * member passes; with one, staff whose role lacks it are sent to the "no access" page.
 */
export async function requireAdmin(permission?: Permission): Promise<AdminIdentity> {
  try {
    const admin = await getAdmin();
    if (permission && !can(admin.role, permission)) throw new AuthError("FORBIDDEN");
    return admin;
  } catch (e) {
    if (e instanceof AuthError) {
      if (e.code === "UNAUTHENTICATED") redirect("/admin/login");
      if (e.code === "REVOKED") redirect("/admin/login?error=forbidden");
      redirect("/admin/no-access");
    }
    throw e;
  }
}

/** Non-throwing check for showing or hiding parts of a page the role can't use. */
export async function adminCan(permission: Permission) {
  return can((await getAdmin()).role, permission);
}
