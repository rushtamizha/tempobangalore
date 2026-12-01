import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/security/rate-limit";
import { requestMeta } from "@/lib/security/request";
import { documentView, quotationViewFor, receiptViewFor, renderView, voucherViewFor } from "@/modules/crm/server/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Customer link for an issued invoice, note, receipt, voucher or quotation. The token is 32 random bytes; the
 * prefix says which table it belongs to. Drafts are never served. Links are private and kept out of search.
 */
const TABLES = {
  i: { table: "documents", column: "share_token", load: documentView },
  r: { table: "payments", column: "share_token", load: receiptViewFor },
  v: { table: "bookings", column: "voucher_token", load: voucherViewFor },
  q: { table: "quotations", column: "share_token", load: quotationViewFor },
} as const;

const notFound = () => new NextResponse("This link is not valid. Please ask us for a new one.", { status: 404, headers: { "X-Robots-Tag": "noindex" } });

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[irvq]_[A-Za-z0-9_-]{32}$/.test(token)) return notFound();
  const { ip } = await requestMeta();
  if (!(await rateLimit(`doc-link:${ip ?? "unknown"}`, 60, 600, { failOpen: true }))) {
    return new NextResponse("Too many requests. Please try again in a few minutes.", { status: 429 });
  }
  const t = TABLES[token[0] as keyof typeof TABLES];
  const { data: row } = await serviceClient().from(t.table).select("id").eq(t.column, token).maybeSingle();
  if (!row) return notFound();
  if (t.table === "documents") {
    const { data: d } = await serviceClient().from("documents").select("status").eq("id", row.id).single();
    if (d?.status === "draft") return notFound();
  }
  const doc = await t.load(row.id);
  if (!doc) return notFound();
  const pdf = await renderView(doc.view);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${doc.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
