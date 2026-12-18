import "server-only";
import { routeOf, tripRoute, whenLabel } from "@/components/admin/crm/list-bits";
import type { EnquiryRow } from "@/components/admin/crm/enquiries-list";
import { formatDateTime, istLocalToISO } from "@/lib/utils";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { ENQUIRY_STATUS_LABEL } from "@/modules/crm/shared";

/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON and embedded rows from Supabase */

/** What a row in an enquiry list needs, for Enquiries and for the Enquiries tab in Bookings. */
export const ENQUIRY_LIST_SELECT =
  "id, status, trip_type, journey, pickup_address, next_follow_up_at, created_at, is_test, passenger_count, capacity, lead:guest_leads(full_name, phone)";

/** Still being worked on: these need a reply or a follow-up. Booked, lost and spam enquiries are done. */
export const OPEN_ENQUIRY_STATUSES = ["new", "contacted", "quoted"];
const OPEN = new Set(OPEN_ENQUIRY_STATUSES);
const DAY = 86_400_000;

export function enquiryRow(e: any, now: number): EnquiryRow {
  const name: string = e.lead?.full_name ?? "Guest";
  const pax = e.passenger_count ?? e.capacity;
  const travel = typeof e.journey?.pickupAt === "string" ? istLocalToISO(e.journey.pickupAt) : null;
  const follow = e.next_follow_up_at as string | null;
  const age = Math.floor((now - new Date(e.created_at).getTime()) / DAY);
  return {
    id: e.id as string, href: `/admin/enquiries/${e.id}`, name, phone: e.lead?.phone as string | undefined, status: e.status as string,
    statusLabel: ENQUIRY_STATUS_LABEL[e.status] ?? e.status, test: Boolean(e.is_test),
    trip: [TRIP_LABELS[e.trip_type as TripType], routeOf(e.journey) || String(e.pickup_address ?? "").split(",")[0], pax ? `${pax} people` : ""].filter(Boolean).join(" · "),
    route: tripRoute(e.journey, TRIP_LABELS[e.trip_type as TripType] ?? "Trip"), people: pax ? String(pax) : null,
    travel: travel ? whenLabel(travel) : null,
    follow: follow ? whenLabel(follow) : null, open: OPEN.has(e.status),
    overdue: Boolean(follow) && OPEN.has(e.status) && new Date(follow!).getTime() < now,
    waiting: e.status === "new" && age >= 1 ? `Not contacted for ${age} day${age === 1 ? "" : "s"}` : null,
    received: whenLabel(e.created_at), receivedFull: formatDateTime(e.created_at),
  };
}
