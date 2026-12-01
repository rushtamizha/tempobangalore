import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin } from "@/lib/security/request";
import { requireAdmin } from "@/modules/auth/guard";
import { signUpload } from "@/modules/admin/cloudinary";

export async function POST(req: NextRequest) {
  try { await assertSameOrigin(); } catch { return NextResponse.json({ error: "Forbidden" }, { status: 403 }); }
  const { folder } = (await req.json().catch(() => ({}))) as { folder?: string };
  // Vendor vehicle photos belong to whoever manages vendors; every other folder is website content.
  await requireAdmin(folder === "vendors" ? "vendors" : "content");
  const sig = signUpload(String(folder ?? "general"));
  if (!sig) return NextResponse.json({ error: "Cloudinary is not configured" }, { status: 503 });
  return NextResponse.json(sig, { headers: { "Cache-Control": "no-store" } });
}
