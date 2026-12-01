import { NextResponse } from "next/server";
import { requireAdmin } from "@/modules/auth/guard";
import { monthRange } from "@/modules/crm/server/lists";
import { bookingProfit } from "@/modules/crm/server/reports";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  // Quote every cell and neutralise spreadsheet formulas.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  await requireAdmin("finance");
  const u = new URL(req.url);
  const { from, to } = monthRange(u.searchParams.get("from") ?? undefined, u.searchParams.get("to") ?? undefined);
  const rows = await bookingProfit(from, to);
  const head = ["Booking", "Trip date", "Status", "Service", "Customer", "Vendor", "Revenue before GST", "Vendor cost", "Own costs", "Profit", "Still to collect"];
  const body = rows.map((r) => [r.reference, r.date, r.status, r.service, r.customer, r.vendor, r.revenue, r.vendorCost, r.companyCost, r.profit, r.balanceDue].map(cell).join(","));
  return new NextResponse([head.map(cell).join(","), ...body].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="profit-${from}-to-${to}.csv"`, "Cache-Control": "private, no-store" },
  });
}
