import { cookies, draftMode } from "next/headers";
import { PREVIEW_COOKIE } from "@/modules/cms/preview";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/guard";

/** Admin-only: enable draft mode and open a page preview. Requires both an admin session and the page's preview token. */
export async function GET(req: NextRequest) {
  await requireAdmin("content");
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const type = req.nextUrl.searchParams.get("type");
  if (!/^[a-z0-9/-]+$/.test(slug) || !/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  (await draftMode()).enable();
  (await cookies()).set(PREVIEW_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 3600 });
  redirect(`${type === "blog" ? "/blog" : ""}/${slug}`);
}
