import { formatDateTime, istLocalToISO } from "@/lib/utils";
import { TRIP_LABELS, type Journey } from "./schemas";

/**
 * The customer's address for the trip, from the place picked in the search: where the trip starts, or the city end of
 * an airport trip. Saved as the pickup address so the booking form doesn't ask for it a second time.
 */
export function pickupAddressOf(j: Journey): string {
  return j.tripType === "airport" ? j.location.label : j.pickup.label;
}

/** Human-readable [label, value] pairs for a journey (used in UI summaries and emails). */
export function describeJourney(j: Journey): [string, string][] {
  const at = (local: string) => formatDateTime(istLocalToISO(local));
  const rows: [string, string][] = [["Trip", TRIP_LABELS[j.tripType]]];
  switch (j.tripType) {
    case "round_trip":
      rows.push(["From", j.pickup.label], ["To", j.destination.label], ["Pickup", at(j.pickupAt)], ["Return", at(j.returnAt)]);
      break;
    case "one_way":
      rows.push(["From", j.pickup.label], ["To", j.destination.label], ["Pickup", at(j.pickupAt)]);
      break;
    case "local": {
      const [h, k] = j.packageKey.split("-");
      rows.push(["Pickup", j.pickup.label], ["Package", `${h} hrs / ${k} km`], ["Pickup time", at(j.pickupAt)]);
      break;
    }
    case "airport":
      if (j.direction === "pickup") rows.push(["From", `${j.airportCode} · ${j.terminal}`], ["To", j.location.label]);
      else rows.push(["From", j.location.label], ["To", `${j.airportCode} · ${j.terminal}`]);
      rows.push([j.direction === "pickup" ? "Flight arrival" : "Departure", at(j.pickupAt)]);
      break;
  }
  return rows;
}

/** Start/end window for fleet scheduling. */
export function journeyWindow(j: Journey): { start: string; end: string } {
  const start = istLocalToISO(j.pickupAt);
  const hours = j.tripType === "local" ? Number(j.packageKey.split("-")[0]) : j.tripType === "airport" ? 4 : 14;
  const end = j.tripType === "round_trip"
    ? istLocalToISO(j.returnAt)
    : new Date(new Date(start).getTime() + hours * 3_600_000).toISOString();
  return { start, end };
}
