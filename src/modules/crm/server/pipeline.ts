import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { routeOf, whenLabel, dayLabel } from "@/components/admin/crm/list-bits";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { SERVICE_LABEL, rupees, stageProgress, todayIST, type ServiceType } from "../shared";
import { STAGE_TITLES } from "../stages";
import { num } from "./common";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

export type PipelineItem = {
  id: string;
  kind: "enquiry" | "quotation" | "booking";
  href: string;
  name: string;
  phone: string | null;
  /** Booking reference or quotation number. */
  ref: string | null;
  /** The trip in a few words: "Round trip · Koramangala → Mysuru". */
  line: string;
  /** "Trip Tomorrow, 6:00 am", "Follow up Today, 5:00 pm", "Received Yesterday, 2:10 pm". */
  when: string | null;
  /** What the date is: "Trip", "Follow up", "Received", "Valid until", "Created". */
  whenKind: string | null;
  whenFull: string | null;
  /** What is holding the item at this step, e.g. "Balance ₹4,000 to collect". */
  note: string | null;
  warn: boolean;
  test: boolean;
};
export type PipelineStage = { index: number; title: string; items: PipelineItem[] };

const DAY = 86_400_000;
const open = ["new", "contacted", "quoted"];

/** Money shown on the board depends on the role: sales never sees vendor costs or profit. */
export type PipelineAccess = { money: boolean; vendors: boolean; finance: boolean };

/**
 * Every open enquiry, quotation and booking, placed at the step of the 13-step workflow it has reached.
 * Bookings use the same rules as the progress card on the booking page. Settled bookings have finished all steps.
 */
export async function getPipeline(access: PipelineAccess): Promise<PipelineStage[]> {
  const db = serviceClient();
  const [{ data: enquiries }, { data: quotations }, { data: bookings }] = await Promise.all([
    db.from("enquiries").select("id, status, created_at, next_follow_up_at, trip_type, service_type, journey, pickup_address, is_test, lead:guest_leads(full_name, phone)")
      .in("status", open).order("created_at").limit(300),
    db.from("quotations").select("id, number, status, customer_name, customer_phone, total, valid_until, created_at, is_test, enquiry_id, service_type")
      .is("booking_id", null).in("status", ["draft", "sent", "accepted"]).order("created_at").limit(300),
    db.from("bookings")
      .select("id, reference, status, guest_name, guest_phone, start_at, enquiry_id, quotation_id, voucher_token, vendor_id, vehicle_id, vehicle_reg, driver_name, settled_at, is_test, trip_type, journey, trip_started_at, model:vehicle_models(name), vendor:vendors(name), vehicle:vehicles(registration_no)")
      .not("status", "in", "(cancelled,declined)").is("settled_at", null).order("start_at").limit(500),
  ]);

  // Money and documents for the open bookings, in chunks so the request stays short.
  const ids = ((bookings ?? []) as any[]).map((b) => b.id as string);
  const fin = new Map<string, any>();
  const proforma = new Set<string>();
  const advance = new Set<string>();
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const [f, d, p] = await Promise.all([
      db.from("booking_finance").select("booking_id, expected_total, received, balance_due, vendor_balance, profit").in("booking_id", chunk),
      db.from("documents").select("booking_id").in("booking_id", chunk).eq("kind", "proforma").eq("status", "issued"),
      db.from("payments").select("booking_id").in("booking_id", chunk).eq("kind", "advance").is("voided_at", null),
    ]);
    for (const r of (f.data ?? []) as any[]) fin.set(r.booking_id, r);
    for (const r of (d.data ?? []) as any[]) proforma.add(r.booking_id);
    for (const r of (p.data ?? []) as any[]) advance.add(r.booking_id);
  }

  const stages: PipelineStage[] = STAGE_TITLES.map((title, index) => ({ index, title, items: [] }));
  const put = (i: number, item: PipelineItem) => stages[i]?.items.push(item);
  const now = Date.now();
  const today = todayIST();

  // Quotations still open stand in for their enquiry from the Quotation step on.
  const quoted = new Set(((quotations ?? []) as any[]).map((q) => q.enquiry_id).filter(Boolean));

  for (const e of (enquiries ?? []) as any[]) {
    const name: string = e.lead?.full_name ?? "Customer";
    const line = [TRIP_LABELS[e.trip_type as TripType] ?? SERVICE_LABEL[e.service_type as ServiceType], routeOf(e.journey) || String(e.pickup_address ?? "").split(",")[0]].filter(Boolean).join(" · ");
    const base = { id: e.id, kind: "enquiry" as const, href: `/admin/enquiries/${e.id}`, name, phone: e.lead?.phone ?? null, ref: null, line, test: Boolean(e.is_test) };
    if (e.status === "new") {
      const age = Math.floor((now - new Date(e.created_at).getTime()) / DAY);
      put(0, { ...base, when: `Received ${whenLabel(e.created_at)}`, whenKind: "Received", whenFull: formatDateTime(e.created_at), note: age >= 1 ? `Not contacted for ${age} day${age === 1 ? "" : "s"}` : "Not contacted yet", warn: age >= 1 });
    } else if (e.status === "contacted") {
      const follow = e.next_follow_up_at as string | null;
      const late = Boolean(follow) && new Date(follow!).getTime() < now;
      put(1, { ...base, when: follow ? `Follow up ${whenLabel(follow)}` : null, whenKind: "Follow up", whenFull: follow ? formatDateTime(follow) : null, note: late ? "Follow-up time passed" : follow ? null : "No follow-up time set", warn: late || !follow });
    } else if (!quoted.has(e.id)) {
      put(2, { ...base, when: `Received ${whenLabel(e.created_at)}`, whenKind: "Received", whenFull: formatDateTime(e.created_at), note: "Marked quoted, but no open quotation", warn: true });
    }
  }

  for (const q of (quotations ?? []) as any[]) {
    const base = {
      id: q.id, kind: "quotation" as const, href: `/admin/quotations/${q.id}`, name: q.customer_name, phone: q.customer_phone ?? null, ref: q.number ?? null,
      line: [SERVICE_LABEL[q.service_type as ServiceType], access.money ? rupees(q.total) : null].filter(Boolean).join(" · "), test: Boolean(q.is_test),
    };
    if (q.status === "draft") {
      put(2, { ...base, when: `Created ${whenLabel(q.created_at)}`, whenKind: "Created", whenFull: formatDateTime(q.created_at), note: "Draft: finish it and send it", warn: false });
    } else {
      const lapsed = q.status === "sent" && Boolean(q.valid_until) && q.valid_until < today;
      put(3, {
        ...base, when: q.valid_until ? `Valid until ${dayLabel(q.valid_until)}` : null, whenKind: "Valid until", whenFull: q.valid_until ? dayLabel(q.valid_until, false) : null,
        note: q.status === "accepted" ? "Accepted: make the booking" : lapsed ? "Validity ended" : "Sent, waiting for the customer", warn: q.status === "accepted" || lapsed,
      });
    }
  }

  for (const b of (bookings ?? []) as any[]) {
    const f = fin.get(b.id);
    const hasVehicleAndDriver = Boolean((b.vehicle_id || b.vehicle_reg) && b.driver_name);
    const states = stageProgress({
      hasEnquiry: Boolean(b.enquiry_id), followedUp: Boolean(b.enquiry_id) && (Boolean(b.quotation_id) || b.status !== "pending_confirmation"),
      hasQuotation: Boolean(b.quotation_id), status: b.status, hasProforma: proforma.has(b.id) || advance.has(b.id),
      hasVoucher: Boolean(b.voucher_token), hasVendor: Boolean(b.vendor_id), hasVehicleAndDriver,
      balanceDue: num(f?.balance_due), vendorBalance: num(f?.vendor_balance), settled: Boolean(b.settled_at),
    });
    // A booking waiting for confirmation is at Customer confirmation, even when it came straight from the website.
    const at = b.status === "pending_confirmation" ? 3 : states.indexOf("current");
    if (at < 0) continue;
    const reg = b.vehicle?.registration_no ?? b.vehicle_reg;
    const soon = new Date(b.start_at).getTime() - now < 2 * DAY;
    const late = new Date(b.start_at).getTime() < now;
    const notes: Record<number, [string | null, boolean]> = {
      3: ["Waiting for your confirmation", late],
      4: [num(f?.expected_total) > 0 ? (access.money ? `No advance yet · total ${rupees(f.expected_total)}` : "No advance yet") : "Price not set yet", soon],
      5: ["Advance in: send the voucher", soon],
      6: ["No vendor or own vehicle yet", soon],
      7: [b.vendor?.name ? `Vendor ${b.vendor.name}: add vehicle and driver` : "Add the vehicle and driver", soon],
      8: [[reg, b.driver_name].filter(Boolean).join(" · ") || null, late],
      9: [b.trip_started_at ? `On the road since ${whenLabel(b.trip_started_at)}` : "On the road", false],
      10: [access.money && f ? `Balance ${rupees(f.balance_due)} to collect` : "Balance to collect", true],
      11: [access.vendors && f ? `Vendor balance ${rupees(f.vendor_balance)} to pay` : "Vendor to pay", false],
      12: [access.finance && f ? `Profit ${rupees(f.profit)}: mark it settled` : "Mark the booking settled", false],
    };
    const [note, warn] = notes[at] ?? [null, false];
    put(at, {
      id: b.id, kind: "booking", href: `/admin/bookings/${b.id}`, name: b.guest_name, phone: b.guest_phone ?? null, ref: b.reference,
      line: [b.model?.name, TRIP_LABELS[b.trip_type as TripType], routeOf(b.journey)].filter(Boolean).join(" · "),
      when: `Trip ${whenLabel(b.start_at)}`, whenKind: "Trip", whenFull: formatDateTime(b.start_at), note, warn, test: Boolean(b.is_test),
    });
  }
  return stages;
}
