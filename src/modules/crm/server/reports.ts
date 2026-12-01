import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { num } from "./common";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const istStart = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString();
const istEnd = (d: string) => new Date(`${d}T23:59:59.999+05:30`).toISOString();

async function financeFor(ids: string[]) {
  const map = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await serviceClient().from("booking_finance").select("*").in("booking_id", ids.slice(i, i + 200));
    for (const f of (data ?? []) as any[]) map.set(f.booking_id, f);
  }
  return map;
}

/** Trips that started in the range, with what we billed, what they cost and the profit. Test bookings are left out. */
export async function bookingProfit(from: string, to: string) {
  const { data } = await serviceClient().from("bookings")
    .select("id, reference, start_at, status, service_type, trip_type, guest_name, vendor:vendors(name)")
    .eq("is_test", false).in("status", ["completed", "in_progress", "assigned", "confirmed", "cancelled"])
    .gte("start_at", istStart(from)).lte("start_at", istEnd(to)).order("start_at").limit(2000);
  const rows = (data ?? []) as any[];
  const fin = await financeFor(rows.map((r) => r.id));
  return rows.map((r) => {
    const f = fin.get(r.id) ?? {};
    return {
      id: r.id, reference: r.reference, date: String(r.start_at).slice(0, 10), status: r.status, service: r.service_type ?? r.trip_type,
      customer: r.guest_name, vendor: r.vendor?.name ?? "", revenue: num(f.revenue), vendorCost: num(f.vendor_payable), companyCost: num(f.company_cost),
      profit: num(f.profit), balanceDue: num(f.balance_due), invoiced: num(f.billed) > 0,
    };
  });
}

export async function reportSummary(from: string, to: string) {
  const db = serviceClient();
  const [docs, pays, bookings, enquiries, open, staff] = await Promise.all([
    db.from("documents").select("kind, taxable, cgst, sgst, igst, total, booking:bookings!inner(is_test)").eq("status", "issued").in("kind", ["invoice", "debit_note", "credit_note"])
      .gte("doc_date", from).lte("doc_date", to).eq("booking.is_test", false).limit(5000),
    db.from("payments").select("kind, amount, mode, booking:bookings!inner(is_test)").is("voided_at", null).gte("paid_on", from).lte("paid_on", to).eq("booking.is_test", false).limit(5000),
    db.from("bookings").select("status, service_type, trip_type, source, created_by").eq("is_test", false).gte("created_at", istStart(from)).lte("created_at", istEnd(to)).limit(5000),
    db.from("enquiries").select("status, assigned_to, source").eq("is_test", false).gte("created_at", istStart(from)).lte("created_at", istEnd(to)).limit(5000),
    db.from("bookings").select("id, reference, guest_name, guest_phone, start_at, status").eq("is_test", false).in("status", ["confirmed", "assigned", "in_progress", "completed"]).limit(3000),
    db.from("staff_users").select("id, full_name, email"),
  ]);
  const sign = (k: string) => (k === "credit_note" ? -1 : 1);
  const d = (docs.data ?? []) as any[];
  const sales = {
    invoices: d.filter((x) => x.kind === "invoice").length,
    taxable: d.reduce((s, x) => s + sign(x.kind) * num(x.taxable), 0),
    gst: d.reduce((s, x) => s + sign(x.kind) * (num(x.cgst) + num(x.sgst) + num(x.igst)), 0),
    total: d.reduce((s, x) => s + sign(x.kind) * num(x.total), 0),
    cgst: d.reduce((s, x) => s + sign(x.kind) * num(x.cgst), 0),
    sgst: d.reduce((s, x) => s + sign(x.kind) * num(x.sgst), 0),
    igst: d.reduce((s, x) => s + sign(x.kind) * num(x.igst), 0),
  };
  const p = (pays.data ?? []) as any[];
  const collections = {
    received: p.filter((x) => x.kind !== "refund").reduce((s, x) => s + num(x.amount), 0),
    refunded: p.filter((x) => x.kind === "refund").reduce((s, x) => s + num(x.amount), 0),
  };
  const b = (bookings.data ?? []) as any[];
  const count = (rows: any[], key: (r: any) => string) => rows.reduce<Record<string, number>>((m, r) => { const k = key(r) || "other"; m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const e = (enquiries.data ?? []) as any[];
  const funnel = {
    total: e.length,
    quoted: e.filter((x) => ["quoted", "converted"].includes(x.status)).length,
    booked: e.filter((x) => x.status === "converted").length,
    lost: e.filter((x) => x.status === "closed").length,
  };
  // Receivables: every live booking that still owes money, whenever it was made.
  const openRows = (open.data ?? []) as any[];
  const fin = await financeFor(openRows.map((r) => r.id));
  const receivables = openRows.map((r) => ({ ...r, due: num(fin.get(r.id)?.balance_due) })).filter((r) => r.due > 0.5).sort((x, y) => y.due - x.due);
  const staffRows = ((staff.data ?? []) as any[]).map((s) => ({
    name: s.full_name,
    enquiries: e.filter((x) => x.assigned_to === s.id).length,
    bookings: b.filter((x) => x.created_by && String(x.created_by).toLowerCase() === String(s.email).toLowerCase()).length,
  }));
  return {
    sales, collections, funnel, receivables,
    bookings: { total: b.length, byStatus: count(b, (r) => r.status), byService: count(b, (r) => r.service_type ?? r.trip_type), bySource: count(b, (r) => r.source) },
    enquirySources: count(e, (r) => r.source),
    staff: staffRows,
  };
}
