import "server-only";
import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";
import { serviceClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { hashToken, safeEqual } from "@/lib/security/tokens";
import { calculateFare, type DiscountRule, type FareResult } from "@/modules/fares/engine";
import { TABLE_DISTANCE_NOTE } from "@/modules/fares/road-table";
import { airportRoad, roadRoute, type RoadRoute } from "@/modules/fares/distance";
import { getAirports, getFleet, getPricing, getSettings, TAGS } from "@/modules/content/queries";
import type { VehicleModel } from "@/modules/content/types";
import { journeySchema, type Journey } from "./schemas";

export const ENQUIRY_COOKIE = "tib_enq";

export interface EnquirySession {
  id: string;
  leadId: string;
  journey: Journey;
  categoryId: string | null;
  capacity: number | null;
  pickupAddress: string;
  notes: string | null;
  guest: { fullName: string; phone: string; email: string | null };
}

/** Load the guest's in-progress enquiry from the HttpOnly cookie token (no IDs in URLs → no IDOR). */
export async function getEnquirySession(): Promise<EnquirySession | null> {
  if (!isSupabaseConfigured) return null;
  const token = (await cookies()).get(ENQUIRY_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const { data } = await serviceClient()
    .from("enquiries")
    .select("id, lead_id, journey, category_id, capacity, pickup_address, notes, created_at, lead:guest_leads(full_name, phone, email)")
    .eq("access_token_hash", hashToken(token))
    .gt("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .maybeSingle();
  if (!data) return null;
  const lead = data.lead as unknown as { full_name: string; phone: string; email: string | null };
  // Re-parse stored journey without the "future date" refinement failing old sessions
  const journey = data.journey as Journey;
  return {
    id: data.id, leadId: data.lead_id, journey, categoryId: data.category_id, capacity: data.capacity,
    pickupAddress: data.pickup_address, notes: data.notes,
    guest: { fullName: lead.full_name, phone: lead.phone, email: lead.email },
  };
}

export const isJourneyStillValid = (j: Journey) => journeySchema.safeParse(j).success;

/** Private discount rules (coupon codes never leave the server). */
const getDiscounts = unstable_cache(async (): Promise<DiscountRule[]> => {
  if (!isSupabaseConfigured) return [];
  const { data } = await serviceClient().from("discount_rules").select("*").eq("is_active", true);
  return (data ?? []).map((d) => ({ ...d, value: Number(d.value), max_discount: d.max_discount === null ? null : Number(d.max_discount), min_fare: Number(d.min_fare) }));
}, ["discounts"], { tags: [TAGS.pricing], revalidate: 300 });

/**
 * The road a fare is worked out from: to the destination on an outstation trip, and between the airport and the
 * customer's place on an airport transfer. Null for local trips, and for a trip whose distance isn't known.
 */
export async function resolveRoute(j: Journey): Promise<RoadRoute | null> {
  if (j.tripType === "round_trip" || j.tripType === "one_way") return roadRoute(j.pickup, j.destination);
  if (j.tripType !== "airport") return null;
  const airport = (await getAirports()).find((a) => a.code === j.airportCode);
  if (!airport) return null;
  const at = { label: airport.name };
  return j.direction === "pickup" ? airportRoad(at, j.location) : airportRoad(j.location, at);
}

/** Server-side fare for one model. The browser never supplies prices. */
export async function quoteModel(j: Journey, model: VehicleModel, opts: { couponCode?: string | null; route?: RoadRoute | null } = {}): Promise<FareResult> {
  if (model.availability === "enquiry_only") {
    return { kind: "quote", reason: "This vehicle is available on enquiry", couponError: null, calculatedAt: new Date().toISOString() };
  }
  const [pricing, discounts, { site }] = await Promise.all([getPricing(), getDiscounts(), getSettings()]);
  const route = opts.route !== undefined ? opts.route : await resolveRoute(j);
  return calculateFare({
    journey: j,
    modelId: model.id,
    pricing: { ...pricing, discounts },
    distanceKm: route?.km ?? null,
    distanceNote: route?.source === "table" ? TABLE_DISTANCE_NOTE : null,
    couponCode: opts.couponCode,
    baseInclusions: [...site.defaultInclusions, ...model.inclusions],
    baseExclusions: [...site.defaultExclusions, ...model.exclusions],
  });
}

export async function quoteAll(j: Journey) {
  const [{ models, categories }, route] = await Promise.all([getFleet(), resolveRoute(j)]);
  const visible = models.filter((m) => m.availability !== "hidden");
  const quotes = await Promise.all(visible.map((m) => quoteModel(j, m, { route })));
  return { categories, route, results: visible.map((model, i) => ({ model, fare: quotes[i]! })) };
}

export async function getBookingForGuest(reference: string, token: string) {
  if (!isSupabaseConfigured || !/^TIB\d{11}$/.test(reference) || !token || token.length > 100) return null;
  const { data } = await serviceClient()
    .from("bookings")
    .select("reference, view_token_hash, status, trip_type, journey, guest_name, contact_email, pickup_address, fare_snapshot, fare_total, is_custom_quote, created_at, confirmed_at, model:vehicle_models(name, slug, seats), passengers:booking_passengers(full_name, age)")
    .eq("reference", reference)
    .maybeSingle();
  if (!data || !safeEqual(data.view_token_hash, hashToken(token))) return null;
  const rest: Partial<typeof data> = { ...data };
  delete rest.view_token_hash;
  return rest as unknown as {
    reference: string; status: string; trip_type: string; journey: Journey; guest_name: string; contact_email: string;
    pickup_address: string; fare_snapshot: { fare: FareResult; vehicle: { name: string } }; fare_total: number | null;
    is_custom_quote: boolean; created_at: string; confirmed_at: string | null;
    model: { name: string; slug: string; seats: number }; passengers: { full_name: string; age: number | null }[];
  };
}
