/** Suggestions for the pickup and drop fields: Google Places when a key is set, a short local list otherwise. */
export type Suggestion = { label: string; main: string; secondary?: string; placeId?: string };

/** How many suggestions the list shows, so it still fits above a phone keyboard with the "as typed" row. */
export const MAX_SUGGESTIONS = 5;

// Used only until a Google Maps key is added: a few common places, so the form still works.
export const LOCAL_SUGGESTIONS = [
  "Kempegowda International Airport, Bengaluru", "Majestic (Kempegowda Bus Station), Bengaluru", "MG Road, Bengaluru",
  "Koramangala, Bengaluru", "Indiranagar, Bengaluru", "Whitefield, Bengaluru", "Electronic City, Bengaluru",
  "HSR Layout, Bengaluru", "Jayanagar, Bengaluru", "JP Nagar, Bengaluru", "Marathahalli, Bengaluru", "Hebbal, Bengaluru",
  "Yelahanka, Bengaluru", "Banashankari, Bengaluru", "Rajajinagar, Bengaluru", "Malleshwaram, Bengaluru",
  "Bellandur, Bengaluru", "Sarjapur Road, Bengaluru", "Bannerghatta Road, Bengaluru", "Yeshwanthpur, Bengaluru",
  "Mysuru, Karnataka", "Coorg (Madikeri), Karnataka", "Chikmagalur, Karnataka", "Ooty, Tamil Nadu", "Chennai, Tamil Nadu",
  "Pondicherry", "Hampi, Karnataka", "Gokarna, Karnataka", "Wayanad, Kerala", "Tirupati, Andhra Pradesh",
  "Sakleshpur, Karnataka", "Kodaikanal, Tamil Nadu", "Munnar, Kerala", "Goa", "Hyderabad, Telangana",
  "Nandi Hills, Karnataka", "Dharmasthala, Karnataka", "Udupi, Karnataka", "Mangaluru, Karnataka",
].map((label): Suggestion => {
  const [main, ...rest] = label.split(",");
  return { label, main: main!.trim(), secondary: rest.join(",").trim() || undefined };
});

export function localMatches(q: string): Suggestion[] {
  const lq = q.trim().toLowerCase();
  return lq.length < 2 ? [] : LOCAL_SUGGESTIONS.filter((s) => s.label.toLowerCase().includes(lq)).slice(0, MAX_SUGGESTIONS);
}

type Prediction = { placeId?: string; text?: { text: string }; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } };

/** The suggestions in a Places API (New) autocomplete response. */
export function suggestionsFromGoogle(json: unknown): Suggestion[] {
  const list = (json as { suggestions?: { placePrediction?: Prediction }[] } | null)?.suggestions ?? [];
  return list
    .map((s) => s.placePrediction)
    .filter((p): p is Prediction => Boolean(p?.text?.text))
    .slice(0, MAX_SUGGESTIONS)
    .map((p) => ({
      label: p.text!.text,
      main: p.structuredFormat?.mainText?.text ?? p.text!.text,
      secondary: p.structuredFormat?.secondaryText?.text,
      placeId: p.placeId,
    }));
}

/**
 * Offer "Use this address as typed" whenever there is something to keep, unless a suggestion already says exactly
 * that. Google often can't find a house number or a landmark, and the typed address is always accepted.
 */
export function offerTyped(q: string, items: Suggestion[]): boolean {
  const t = q.trim().toLowerCase();
  return t.length >= 2 && !items.some((s) => s.label.toLowerCase() === t);
}

/**
 * Typing over a place picked from Google keeps its exact location while the text still contains that place, so
 * adding a flat number or a landmark to it doesn't lose it. Changing the place itself drops it.
 */
export function keepsPlace(text: string, picked: { label: string } | null): boolean {
  return Boolean(picked && picked.label && text.includes(picked.label));
}

/** A postal address from Google, whole (without the country) and in the parts the Settings form keeps. */
export type AddressParts = { full: string; street: string; locality: string; region: string; postalCode: string };

type Component = { longText?: string; types?: string[] };

/**
 * The address in a Places API (New) place details answer (fields addressComponents and formattedAddress). The street
 * is the formatted address without its city, state, PIN code and country, e.g. "Plumeria Street, Ramanashree
 * California Gardens Layout" from "…, Bengaluru, Karnataka 560064, India".
 */
export function addressFromGoogle(json: unknown): AddressParts | null {
  const d = json as { formattedAddress?: string; addressComponents?: Component[] } | null;
  if (!d?.formattedAddress) return null;
  const part = (...types: string[]) =>
    types.map((t) => d.addressComponents?.find((c) => c.types?.includes(t))?.longText).find(Boolean) ?? "";
  const locality = part("locality", "postal_town", "administrative_area_level_3");
  const region = part("administrative_area_level_1");
  const postalCode = part("postal_code");
  const country = part("country").toLowerCase();
  const parts = d.formattedAddress.split(",").map((p) => p.trim()).filter(Boolean);
  const full = parts.filter((p) => p.toLowerCase() !== country).join(", ");
  const tail = new Set([locality, region, postalCode, `${region} ${postalCode}`].map((p) => p.trim().toLowerCase()).filter(Boolean));
  const street = parts.filter((p) => p.toLowerCase() !== country && !tail.has(p.toLowerCase())).join(", ");
  return { full, street, locality, region, postalCode };
}
