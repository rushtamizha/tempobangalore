import "server-only";
import { getAirports } from "@/modules/content/queries";
import { tripPairs, vehiclePairs, type ServiceType } from "../documents/model";
import type { Pair } from "../pdf/types";
import { emptyTrip, istToISO, journeyFromTrip, type TripForm } from "../shared";

/** Trip and vehicle rows for a quotation, from the trip form saved with it. */
export async function quotationTrip(q: Record<string, any>): Promise<{ trip: Pair[]; vehicle: Pair[] }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const t: TripForm = { ...emptyTrip(), ...(q.trip ?? {}) };
  const service = q.service_type as ServiceType;
  const startAt = t.startAt ? istToISO(t.startAt) : String(q.created_at);
  const endAt = t.endAt ? istToISO(t.endAt) : startAt;
  const airports = service === "airport" ? await getAirports().catch(() => []) : [];
  const trip = tripPairs({
    serviceType: service,
    journey: journeyFromTrip(service, t),
    tripDetails: t.extra ?? {},
    pickupAddress: t.pickup,
    startAt,
    endAt,
    passengers: t.passengers ?? null,
    airportName: airports.find((a) => a.code === t.airport)?.name ?? t.airport,
  });
  const vehicle = vehiclePairs({
    category: q.model?.category?.name ?? "", model: q.model?.name ?? "", seats: q.model?.seats ?? null, ac: q.model?.is_ac ?? null,
    registration: "", driverName: "", driverPhone: "",
  }, false);
  return { trip, vehicle };
}
