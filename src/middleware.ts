import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, LEGACY_ADMIN_COOKIE, SESSION_SECONDS } from "@/modules/auth/cookie";

// Runs only on /admin: no-cache/noindex headers plus a fast redirect when there is no session cookie.
// Every admin page/action ALSO calls requireAdmin(), which verifies the signed cookie — middleware is not the security boundary.
export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const current = req.cookies.get(ADMIN_COOKIE)?.value;
  const legacy = req.cookies.get(LEGACY_ADMIN_COOKIE)?.value;
  if (path !== "/admin/login" && path !== "/admin/mfa" && !current && !legacy) {
    const login = req.nextUrl.clone();
    login.pathname = "/admin/login";
    login.search = "";
    return NextResponse.redirect(login);
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Sessions from before the cookie moved site-wide: copy the signed value to the new cookie and drop the old one.
  // The value itself is still verified on every request, so this never extends or creates a session.
  if (legacy && !current) {
    const secure = process.env.NODE_ENV === "production";
    res.cookies.set(ADMIN_COOKIE, legacy, { httpOnly: true, secure, sameSite: "strict", path: "/", maxAge: SESSION_SECONDS });
    res.cookies.set(LEGACY_ADMIN_COOKIE, "", { httpOnly: true, secure, sameSite: "strict", path: "/admin", maxAge: 0 });
  }
  return res;
}

export const config = { matcher: ["/admin/:path*"] };
