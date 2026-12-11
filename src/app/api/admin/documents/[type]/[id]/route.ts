import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/auth/guard";
import { documentView, quotationViewFor, receiptViewFor, renderView, statementViewFor, voucherViewFor } from "@/modules/crm/server/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A statement's id is the customer's id; every other type takes the id of its own record.
const LOADERS = { document: documentView, receipt: receiptViewFor, voucher: voucherViewFor, quotation: quotationViewFor, statement: statementViewFor } as const;

/** Admin PDF: any CRM role may open documents (drafts included); vendor costs are never part of a document. */
export async function GET(req: Request, { params }: { params: Promise<{ type: string; id: string }> }) {
  await requireAdmin("crm");
  const { type, id } = await params;
  const load = LOADERS[type as keyof typeof LOADERS];
  if (!load || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const doc = await load(id);
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const pdf = await renderView(doc.view);
  const download = new URL(req.url).searchParams.has("download");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${doc.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
