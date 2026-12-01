import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { PAGE_SIZE } from "@/modules/admin/data";
import { num } from "./common";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const LIMIT = 300;
const dateOk = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
const like = (q: string) => `%${q.replace(/[%_,()]/g, " ").trim()}%`;

/** First and last day of the current month in IST, the default range for money screens. */
export function monthRange(from?: string, to?: string) {
  const now = new Date(Date.now() + 330 * 60_000);
  const first = `${now.toISOString().slice(0, 8)}01`;
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  return { from: dateOk(from) ?? first, to: dateOk(to) ?? last };
}

export async function listDocuments(f: { kind?: string; status?: string; q?: string; from: string; to: string }) {
  let q = serviceClient().from("documents")
    .select("id, kind, number, status, doc_date, taxable, cgst, sgst, igst, total, purpose:data->>purpose, booking:bookings!inner(id, reference, guest_name, is_test)")
    .gte("doc_date", f.from).lte("doc_date", f.to).order("doc_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIMIT);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.status) q = q.eq("status", f.status);
  if (f.q) q = q.or(`number.ilike.${like(f.q)}`);
  const { data } = await q;
  return (data ?? []) as any[];
}

/**
 * Every booking money is expected for (not cancelled or declined), with what the customer owes and has paid,
 * and each of their payments. Used by the customer-wise Payments views.
 */
export async function customerAccounts() {
  const db = serviceClient();
  const { data: bookings } = await db.from("bookings")
    .select("id, reference, status, guest_name, guest_phone, start_at, settled_at, is_test")
    .not("status", "in", "(cancelled,declined)").order("start_at", { ascending: false }).limit(1000);
  const list = (bookings ?? []) as any[];
  const ids = list.map((b) => b.id as string);
  const fin = new Map<string, any>();
  const pays = new Map<string, any[]>();
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const [f, p] = await Promise.all([
      db.from("booking_finance").select("booking_id, expected_total, received, refunded, balance_due").in("booking_id", chunk),
      db.from("payments").select("id, booking_id, kind, amount, paid_on, mode, reference, receipt_number, voided_at, created_at")
        .in("booking_id", chunk).order("paid_on").order("created_at"),
    ]);
    for (const r of (f.data ?? []) as any[]) fin.set(r.booking_id, r);
    for (const r of (p.data ?? []) as any[]) pays.set(r.booking_id, [...(pays.get(r.booking_id) ?? []), r]);
  }
  return list.map((b) => ({ ...b, finance: fin.get(b.id) ?? null, payments: pays.get(b.id) ?? [] }));
}

/** Payments in a period. The list page counts and totals all of them, so the cap is higher than other lists. */
export async function listPayments(f: { kind?: string; mode?: string; from: string; to: string }) {
  let q = serviceClient().from("payments")
    .select("id, kind, amount, paid_on, mode, reference, notes, receipt_number, voided_at, void_reason, booking:bookings!inner(id, reference, guest_name, guest_phone, is_test)")
    .gte("paid_on", f.from).lte("paid_on", f.to).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.mode) q = q.eq("mode", f.mode);
  const { data } = await q;
  return (data ?? []) as any[];
}

export async function listVendorPayments(f: { vendorId?: string; from: string; to: string }) {
  let q = serviceClient().from("vendor_payments")
    .select("id, amount, paid_on, mode, reference, notes, voided_at, void_reason, vendor:vendors(id, name, phone), booking:bookings(id, reference, guest_name)")
    .gte("paid_on", f.from).lte("paid_on", f.to).order("paid_on", { ascending: false }).limit(LIMIT);
  if (f.vendorId) q = q.eq("vendor_id", f.vendorId);
  const { data } = await q;
  return (data ?? []) as any[];
}

/** Payments to our own drivers in a period, newest first. */
export async function listDriverPayments(f: { from: string; to: string }) {
  const { data } = await serviceClient().from("driver_payments")
    .select("id, amount, paid_on, mode, reference, notes, voided_at, void_reason, driver:drivers(id, full_name, phone), booking:bookings(id, reference, guest_name, start_at)")
    .gte("paid_on", f.from).lte("paid_on", f.to).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(LIMIT);
  return (data ?? []) as any[];
}

const istDate = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);

/**
 * Our own drivers (not a vendor's), with the trips they drove and what they were paid, in the period and in all,
 * plus their latest trips for linking a payment to one.
 */
export async function driverSummaries(f: { from: string; to: string }) {
  const db = serviceClient();
  const [{ data: drivers }, { data: trips }, { data: pays }] = await Promise.all([
    db.from("drivers").select("id, full_name, phone, license_no, is_active").is("vendor_id", null).order("full_name"),
    db.from("bookings").select("id, driver_id, reference, guest_name, start_at").not("driver_id", "is", null)
      .not("status", "in", "(cancelled,declined)").order("start_at", { ascending: false }).limit(3000),
    db.from("driver_payments").select("driver_id, amount, paid_on").is("voided_at", null).limit(10000),
  ]);
  const inPeriod = (day: string) => day >= f.from && day <= f.to;
  return ((drivers ?? []) as any[]).map((d) => {
    const mine = ((trips ?? []) as any[]).filter((t) => t.driver_id === d.id);
    const paid = ((pays ?? []) as any[]).filter((p) => p.driver_id === d.id);
    return {
      ...d,
      tripsInPeriod: mine.filter((t) => inPeriod(istDate(t.start_at))).length,
      tripsTotal: mine.length,
      paidInPeriod: paid.filter((p) => inPeriod(p.paid_on)).reduce((s, p) => s + num(p.amount), 0),
      paidTotal: paid.reduce((s, p) => s + num(p.amount), 0),
      lastPaid: paid.reduce<string | null>((m, p) => (!m || p.paid_on > m ? p.paid_on : m), null),
      recentTrips: mine.slice(0, 15).map((t) => ({ id: t.id as string, reference: t.reference as string, guest: t.guest_name as string, start: t.start_at as string })),
    };
  });
}

/** What each vendor is owed across all bookings (assigned cost plus vendor charges, less payments). */
export async function vendorBalances() {
  const db = serviceClient();
  const [{ data: vendors }, { data: rows }, { data: loose }] = await Promise.all([
    db.from("vendors").select("id, name, phone, is_active").order("name"),
    db.from("bookings").select("id, vendor_id").not("vendor_id", "is", null).neq("status", "declined").limit(5000),
    // Payments not tied to a booking (advances to a vendor) reduce the balance too.
    db.from("vendor_payments").select("vendor_id, amount").is("booking_id", null).is("voided_at", null).limit(5000),
  ]);
  const ids = ((rows ?? []) as any[]).map((r) => r.id as string);
  const fins = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("booking_finance").select("booking_id, vendor_payable, vendor_paid").in("booking_id", ids.slice(i, i + 200));
    for (const f of (data ?? []) as any[]) fins.set(f.booking_id, f);
  }
  const map = new Map<string, { owed: number; paid: number; trips: number }>();
  for (const r of (rows ?? []) as any[]) {
    const fin = fins.get(r.id);
    const m = map.get(r.vendor_id) ?? { owed: 0, paid: 0, trips: 0 };
    m.owed += num(fin?.vendor_payable); m.paid += num(fin?.vendor_paid); m.trips += 1;
    map.set(r.vendor_id, m);
  }
  for (const p of (loose ?? []) as any[]) {
    const m = map.get(p.vendor_id) ?? { owed: 0, paid: 0, trips: 0 };
    m.paid += num(p.amount);
    map.set(p.vendor_id, m);
  }
  return ((vendors ?? []) as any[]).map((v) => {
    const m = map.get(v.id) ?? { owed: 0, paid: 0, trips: 0 };
    return { ...v, ...m, balance: Math.round((m.owed - m.paid) * 100) / 100 };
  }).filter((v) => v.is_active || v.trips > 0);
}

/** One vendor's running account, worked out the same way as vendorBalances: trips, what they're owed and what's paid. */
export async function vendorAccount(vendorId: string) {
  const db = serviceClient();
  const [{ data: trips }, { data: loose }] = await Promise.all([
    db.from("bookings").select("id, status").eq("vendor_id", vendorId).neq("status", "declined").limit(5000),
    db.from("vendor_payments").select("amount").eq("vendor_id", vendorId).is("booking_id", null).is("voided_at", null).limit(5000),
  ]);
  const ids = ((trips ?? []) as any[]).map((t) => t.id as string);
  let owed = 0;
  let paid = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("booking_finance").select("vendor_payable, vendor_paid").in("booking_id", ids.slice(i, i + 200));
    for (const f of (data ?? []) as any[]) { owed += num(f.vendor_payable); paid += num(f.vendor_paid); }
  }
  for (const p of (loose ?? []) as any[]) paid += num(p.amount);
  const completed = ((trips ?? []) as any[]).filter((t) => t.status === "completed").length;
  return { trips: ids.length, completed, owed, paid, balance: Math.round((owed - paid) * 100) / 100 };
}

/** One page of quotations, newest first unless `ascending`, with the total that match. */
export async function listQuotations(f: { status?: string; service?: string; q?: string; page: number; ascending?: boolean }) {
  let q = serviceClient().from("quotations")
    .select("id, number, status, customer_name, customer_phone, customer_email, service_type, trip, total, valid_until, created_at, is_test, booking_id, enquiry_id, model:vehicle_models(name)", { count: "exact" })
    .order("created_at", { ascending: Boolean(f.ascending) });
  if (f.status) q = q.eq("status", f.status);
  if (f.service) q = q.eq("service_type", f.service);
  if (f.q) q = q.or(`number.ilike.${like(f.q)},customer_name.ilike.${like(f.q)},customer_phone.ilike.${like(f.q)}`);
  const { data, count, error } = await q.range((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE - 1);
  return { rows: (data ?? []) as any[], count: count ?? 0, error };
}

/** How many quotations have each status, for the tabs. */
export async function quotationCounts() {
  const { data } = await serviceClient().from("quotations").select("status").limit(10000);
  const counts: Record<string, number> = {};
  for (const r of (data ?? []) as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return counts;
}

export async function listTasks(f: { assignee: string | null | "all"; status: "open" | "done" }) {
  let q = serviceClient().from("tasks")
    .select("id, title, notes, kind, priority, status, due_at, assigned_to, booking_id, enquiry_id, created_at, completed_at, completed_by, booking:bookings(id, reference), enquiry:enquiries(id, lead:guest_leads(full_name))")
    .eq("status", f.status).order("due_at", { ascending: f.status === "open", nullsFirst: false }).limit(LIMIT);
  if (f.assignee !== "all") q = f.assignee ? q.eq("assigned_to", f.assignee) : q.is("assigned_to", null);
  const { data } = await q;
  return ((data ?? []) as any[]).map((t) => ({
    ...t,
    link: t.booking ? { href: `/admin/bookings/${t.booking.id}`, label: t.booking.reference } : t.enquiry ? { href: `/admin/enquiries/${t.enquiry.id}`, label: `Enquiry from ${t.enquiry.lead?.full_name ?? "customer"}` } : null,
  }));
}

/** How many open and done tasks one person has (or everyone, with "all"), for the tabs. */
export async function taskCounts(assignee: string | null | "all") {
  const count = async (status: "open" | "done") => {
    let q = serviceClient().from("tasks").select("id", { count: "exact", head: true }).eq("status", status);
    if (assignee !== "all") q = assignee ? q.eq("assigned_to", assignee) : q.is("assigned_to", null);
    return (await q).count ?? 0;
  };
  const [open, done] = await Promise.all([count("open"), count("done")]);
  return { open, done };
}

/** Open enquiries whose follow-up time has come (or comes within the next day). */
export async function followUpsDue() {
  const soon = new Date(Date.now() + 86_400_000).toISOString();
  const { data } = await serviceClient().from("enquiries")
    .select("id, status, next_follow_up_at, trip_type, service_type, assigned_to, lead:guest_leads(full_name, phone)")
    .in("status", ["new", "contacted", "quoted"]).not("next_follow_up_at", "is", null).lte("next_follow_up_at", soon)
    .order("next_follow_up_at").limit(100);
  return (data ?? []) as any[];
}

export async function getStaffOptions() {
  const { data } = await serviceClient().from("staff_users").select("id, full_name").eq("is_active", true).order("full_name");
  return (data ?? []) as { id: string; full_name: string }[];
}
