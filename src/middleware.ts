import { NextResponse, type NextRequest } from "next/server";

// Runs only on /admin: no-cache/noindex headers plus a fast redirect when there is no session cookie.
// Every admin page/action ALSO calls requireAdmin(), which verifies the signed cookie — middleware is not the security boundary.
export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path !== "/admin/login" && path !== "/admin/mfa" && !req.cookies.has("tib_admin")) {
    const login = req.nextUrl.clone();
    login.pathname = "/admin/login";
    login.search = "";
    return NextResponse.redirect(login);
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/admin/:path*"] };
