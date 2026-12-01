import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { stepFor, type Metric, type Point, type Range } from "../analytics-shared";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
/** Calendar day in India for a timestamp. */
const istDay = (ts: string) => new Date(Date.parse(ts) + IST_MS).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

type Event = { day: string; value: number };

/**
 * Leads, quotations sent, advances paid, trips completed and money received for the overview chart.
 * Counted per India day (per week for a year), with the same totals for the period just before.
 * Test records are left out. Advance and earnings are only loaded for roles that handle payments.
 */
export async function getAnalytics(range: Range, withMoney: boolean): Promise<Metric[]> {
  const db = serviceClient();
  const today = istDay(new Date().toISOString());
  const start = addDays(today, -(range - 1));
  const prevStart = addDays(start, -range);
  const from = `${prevStart}T00:00:00+05:30`;

  const [enq, quo, done, pay] = await Promise.all([
    db.from("enquiries").select("created_at").eq("is_test", false).gte("created_at", from).limit(50000),
    db.from("quotations").select("created_at").eq("is_test", false).neq("status", "draft").gte("created_at", from).limit(50000),
    db.from("bookings").select("completed_at").eq("is_test", false).gte("completed_at", from).limit(50000),
    withMoney
      ? db.from("payments").select("paid_on, kind, amount, booking_id, booking:bookings!inner(is_test)")
        .is("voided_at", null).eq("booking.is_test", false).gte("paid_on", prevStart).limit(50000)
      : Promise.resolve({ data: [] as any[], error: null }),
  ]);
  for (const r of [enq, quo, done, pay]) if (r.error) throw new Error(r.error.message);

  const step = stepFor(range);
  const buckets = Math.floor(range / step);
  const ends = Array.from({ length: buckets }, (_, i) => addDays(today, -(buckets - 1 - i) * step));
  const inCurrent = (day: string) => day >= start && day <= today;
  const inPrevious = (day: string) => day >= prevStart && day < start;
  const bucketOf = (day: string) => {
    const back = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY_MS);
    return back < 0 || back >= buckets * step ? -1 : buckets - 1 - Math.floor(back / step);
  };
  const series = (events: Event[]) => {
    const values: number[] = new Array(buckets).fill(0);
    let total = 0, previous = 0;
    for (const e of events) {
      if (inCurrent(e.day)) {
        total += e.value;
        const b = bucketOf(e.day);
        if (b >= 0) values[b]! += e.value;
      } else if (inPrevious(e.day)) previous += e.value;
    }
    const points: Point[] = ends.map((date, i) => ({ date, value: Math.round(values[i]! * 100) / 100 }));
    return { total: Math.round(total * 100) / 100, previous: Math.round(previous * 100) / 100, points };
  };
  const count = (rows: any[] | null, col: string) => (rows ?? []).filter((r) => r[col]).map((r) => ({ day: istDay(r[col]), value: 1 }));

  const payments = (pay.data ?? []) as { paid_on: string; kind: string; amount: number | string; booking_id: string }[];
  const advances = payments.filter((p) => p.kind === "advance");
  // One point per booking per day; the totals count each booking once, even if it paid the advance in parts.
  const advanceDays = [...new Map(advances.map((p) => [`${p.paid_on}|${p.booking_id}`, { day: p.paid_on, value: 1 }])).values()];
  const advance = series(advanceDays);
  advance.total = new Set(advances.filter((p) => inCurrent(p.paid_on)).map((p) => p.booking_id)).size;
  advance.previous = new Set(advances.filter((p) => inPrevious(p.paid_on)).map((p) => p.booking_id)).size;
  const earnings = series(payments.map((p) => ({ day: p.paid_on, value: (p.kind === "refund" ? -1 : 1) * Number(p.amount) })));

  const metrics: (Metric | null)[] = [
    { key: "leads", label: "Leads", hint: "Enquiries received", money: false, ...series(count(enq.data, "created_at")) },
    { key: "quoted", label: "Quoted", hint: "Quotations sent", money: false, ...series(count(quo.data, "created_at")) },
    withMoney ? { key: "advance", label: "Advance paid", hint: "Bookings that paid an advance", money: false, ...advance } : null,
    { key: "completed", label: "Completed", hint: "Trips completed", money: false, ...series(count(done.data, "completed_at")) },
    withMoney ? { key: "earnings", label: "Earnings", hint: "Money received, less refunds", money: true, ...earnings } : null,
  ];
  return metrics.filter((m): m is Metric => m !== null);
}

/** Bookings waiting for confirmation, for the overview's task list. */
export async function getOverviewLists() {
  const { data: pending } = await serviceClient().from("bookings").select("id, reference, guest_name, guest_phone, start_at, created_at")
    .eq("status", "pending_confirmation").order("created_at").limit(5);
  return { pending: (pending ?? []) as any[] };
}
