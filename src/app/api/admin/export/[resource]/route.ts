import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { listResource, toCsv } from "@/modules/admin/data";
import { getResource } from "@/modules/admin/resources";

export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const def = getResource((await params).resource);
  if (!def) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = await requireAdmin(def.minRole === "owner" ? "owner" : "admin");
  const { rows } = await listResource(def, Object.fromEntries(req.nextUrl.searchParams), { all: true });
  await audit(admin, "export", def.table, null, { count: rows.length });
  return new NextResponse(toCsv(def, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${def.key}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
