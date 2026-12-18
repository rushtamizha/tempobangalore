import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { absoluteUrl } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { getSettings } from "@/modules/content/queries";
import { bookingStatusEmail } from "@/modules/email/templates";

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending_confirmation: "Quoted", confirmed: "Confirmed", assigned: "Vehicle assigned",
  in_progress: "Trip in progress", completed: "Completed", cancelled: "Cancelled", declined: "Declined",
};

export async function queueStatusEmail(bookingId: string, status: string, note: string | null) {
  const db = serviceClient();
  const { data: b } = await db.from("bookings")
    .select("id, reference, guest_name, contact_email, start_at, model:vehicle_models(name)")
    .eq("id", bookingId).single();
  // No email on the booking (it's optional on the website and in New booking): there is no one to write to.
  if (!b || !b.contact_email) return;
  const { data: ev } = await db.from("booking_events").select("id").eq("booking_id", bookingId).order("id", { ascending: false }).limit(1).single();
  const { site } = await getSettings();
  const mail = bookingStatusEmail({
    siteName: site.name, reference: b.reference, guestName: b.guest_name, status, when: b.start_at,
    vehicleName: (b.model as unknown as { name: string }).name, note,
    // Guests keep using the link from their first email (token isn't recoverable from its hash).
    viewUrl: absoluteUrl("/contact"), supportPhone: site.phone,
  });
  await db.from("email_outbox").insert({
    dedupe_key: `booking-status:${bookingId}:${ev?.id ?? Date.now()}`, template: `booking_${status}`,
    to_email: b.contact_email, subject: mail.subject, html: mail.html, booking_id: bookingId,
  });
}

export async function getBookingDetail(id: string) {
  await requireAdmin("crm");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = serviceClient();
  const { data: b } = await db.from("bookings")
    .select("*, model:vehicle_models(id, name, seats), vehicle:vehicles(id, registration_no), lead:guest_leads(id, full_name, phone, email, booking_count), passengers:booking_passengers(full_name, age), events:booking_events(id, from_status, to_status, note, created_at, actor:admin_profiles(email))")
    .eq("id", id).maybeSingle();
  if (!b) return null;
  const [{ data: emails }, { data: units }, { data: busy }] = await Promise.all([
    db.from("email_outbox").select("id, to_email, subject, status, attempts, last_error, sent_at, created_at").eq("booking_id", id).order("created_at"),
    db.from("vehicles").select("id, registration_no, status").eq("model_id", b.model_id).order("registration_no"),
    // Overlapping active trips → mark vehicles unavailable in the picker
    db.from("bookings").select("vehicle_id, reference").in("status", ["confirmed", "assigned"]).neq("id", id)
      .not("vehicle_id", "is", null).lte("start_at", b.end_at).gte("end_at", b.start_at),
  ]);
  const conflicts = new Map((busy ?? []).map((x) => [x.vehicle_id as string, x.reference as string]));
  return {
    booking: b,
    emails: emails ?? [],
    vehicles: (units ?? []).map((u) => ({ ...u, conflict: conflicts.get(u.id) ?? null })),
  };
}

export async function getDashboard() {
  await requireAdmin();
  const db = serviceClient();
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const twoWeeksAgo = new Date(now.getTime() - 13 * 86_400_000);
  twoWeeksAgo.setUTCHours(0, 0, 0, 0);
  const [enq24, enq7, pending, upcoming, failedEmails, recentEnquiries, upcomingTrips, enqSeries, bookSeries, statusRows] = await Promise.all([
    count(db.from("enquiries").select("id", { count: "exact", head: true }).gte("created_at", dayAgo)),
    count(db.from("enquiries").select("id", { count: "exact", head: true }).gte("created_at", weekAgo)),
    count(db.from("bookings").select("id", { count: "exact", head: true }).eq("status", "pending_confirmation")),
    count(db.from("bookings").select("id", { count: "exact", head: true }).in("status", ["confirmed", "assigned"]).gte("start_at", now.toISOString())),
    count(db.from("email_outbox").select("id", { count: "exact", head: true }).in("status", ["failed", "dead"])),
    db.from("enquiries").select("id, created_at, trip_type, status, lead:guest_leads(full_name, phone)").order("created_at", { ascending: false }).limit(6),
    db.from("bookings").select("id, reference, start_at, status, guest_name, model:vehicle_models(name), vehicle:vehicles(registration_no)")
      .in("status", ["pending_confirmation", "confirmed", "assigned"]).gte("start_at", now.toISOString()).order("start_at").limit(8),
    db.from("enquiries").select("created_at").gte("created_at", twoWeeksAgo.toISOString()).limit(5000),
    db.from("bookings").select("created_at").gte("created_at", twoWeeksAgo.toISOString()).limit(5000),
    db.from("bookings").select("status").limit(10000),
  ]);
  // 14 daily buckets (IST day boundaries are close enough for a trend chart).
  const days = Array.from({ length: 14 }, (_, i) => new Date(twoWeeksAgo.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  const bucket = (rows: { created_at: string }[] | null) => days.map((d) => (rows ?? []).filter((r) => r.created_at.slice(0, 10) === d).length);
  const statusCounts: Record<string, number> = {};
  for (const r of (statusRows.data ?? []) as { status: string }[]) statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
  return {
    enq24, enq7, pending, upcoming, failedEmails, recentEnquiries: recentEnquiries.data ?? [], upcomingTrips: upcomingTrips.data ?? [],
    series: { days, enquiries: bucket(enqSeries.data), bookings: bucket(bookSeries.data) }, statusCounts,
  };
}
