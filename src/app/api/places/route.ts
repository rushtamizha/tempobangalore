import { NextResponse, type NextRequest } from "next/server";
import { addressFromGoogle, suggestionsFromGoogle } from "@/components/booking/place-suggestions";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, requestMeta } from "@/lib/security/request";

/** Searches one visitor can make in ten minutes: several bookings typed letter by letter fit easily. */
const SEARCHES_PER_10_MIN = 150;

/** Google place ids are letters, digits, "-" and "_". */
const PLACE_ID = /^[\w-]{8,512}$/;

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** One call to Google, never cached. Null (and a log line without the key) when Google doesn't answer. */
async function askGoogle(url: string, init: RequestInit): Promise<Response | null> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(4000) }).catch(() => null);
  if (res?.ok) return res;
  const why = res ? (await res.text().catch(() => "")).slice(0, 200) : "no answer";
  console.error("google places failed", res?.status ?? "", why);
  return null;
}

/**
 * Google Maps for every place and address field, through the server's GOOGLE_MAPS_SERVER_KEY, so the fields need no
 * browser key:
 * - POST /api/places { input } gives suggestions as someone types (Places Autocomplete (New)).
 * - POST /api/places { placeId } gives the full postal address of a picked suggestion, with its PIN code
 *   (Place Details (New), address fields only). Billing, vendor and business address fields use it.
 * Answers are never cached (Google's terms). The chosen place id, and the address someone picks for their own
 * booking or records, may be kept. Not 200 means Google can't answer now: the field keeps working without it.
 */
export async function POST(req: NextRequest) {
  const key = env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) return answer({ error: "Google search is not set up" }, 503);
  try {
    await assertSameOrigin();
  } catch {
    return answer({ error: "Only this website can search" }, 403);
  }
  const body = (await req.json().catch(() => null)) as { input?: unknown; placeId?: unknown } | null;
  const placeId = typeof body?.placeId === "string" && PLACE_ID.test(body.placeId) ? body.placeId : null;
  if (body?.placeId !== undefined && !placeId) return answer({ error: "Unknown place" }, 400);
  const input = typeof body?.input === "string" ? body.input.trim().slice(0, 120) : "";
  if (!placeId && input.length < 2) return answer({ suggestions: [] });
  const { ip } = await requestMeta();
  if (!(await rateLimit(`places:${ip ?? "unknown"}`, SEARCHES_PER_10_MIN, 600))) return answer({ error: "Too many searches" }, 429);

  if (placeId) {
    const res = await askGoogle(`https://places.googleapis.com/v1/places/${placeId}?languageCode=en`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "addressComponents,formattedAddress" },
    });
    const address = res && addressFromGoogle(await res.json().catch(() => null));
    return address ? answer({ address }) : answer({ error: "Google did not answer" }, 502);
  }

  const res = await askGoogle("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    // Any address, landmark or town in India, with places near Bangalore ranked first.
    body: JSON.stringify({
      input,
      languageCode: "en",
      includedRegionCodes: ["in"],
      locationBias: { circle: { center: { latitude: 12.9716, longitude: 77.5946 }, radius: 50000 } },
    }),
  });
  if (!res) return answer({ error: "Google did not answer" }, 502);
  return answer({ suggestions: suggestionsFromGoogle(await res.json().catch(() => null)) });
}
