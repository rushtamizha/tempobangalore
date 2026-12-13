import { describe, expect, it } from "vitest";
import { MAX_SUGGESTIONS, addressFromGoogle, keepsPlace, localMatches, offerTyped, suggestionsFromGoogle } from "@/components/booking/place-suggestions";

describe("place suggestions", () => {
  it("reads Google's autocomplete answer", () => {
    const json = {
      suggestions: [
        { placePrediction: { placeId: "abc", text: { text: "Hebbal, Bengaluru, Karnataka" }, structuredFormat: { mainText: { text: "Hebbal" }, secondaryText: { text: "Bengaluru, Karnataka" } } } },
        { queryPrediction: { text: { text: "hebbal flyover" } } },
        { placePrediction: { placeId: "def", text: { text: "Hebbal Lake" } } },
      ],
    };
    expect(suggestionsFromGoogle(json)).toEqual([
      { label: "Hebbal, Bengaluru, Karnataka", main: "Hebbal", secondary: "Bengaluru, Karnataka", placeId: "abc" },
      { label: "Hebbal Lake", main: "Hebbal Lake", secondary: undefined, placeId: "def" },
    ]);
    expect(suggestionsFromGoogle({ error: { code: 403 } })).toEqual([]);
    expect(suggestionsFromGoogle(null)).toEqual([]);
  });

  it("caps the list so the typed-address row still fits", () => {
    const many = { suggestions: Array.from({ length: 9 }, (_, i) => ({ placePrediction: { placeId: `p${i}`, text: { text: `Place ${i}` } } })) };
    expect(suggestionsFromGoogle(many)).toHaveLength(MAX_SUGGESTIONS);
    expect(localMatches("bengaluru").length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
    expect(localMatches("h")).toEqual([]);
  });

  it("offers the address as typed unless a suggestion says exactly that", () => {
    const hebbal = localMatches("hebbal");
    expect(offerTyped("No 12, 3rd Cross, near Ganesha temple, Hebbal", hebbal)).toBe(true);
    expect(offerTyped("hebbal, bengaluru", hebbal)).toBe(false);
    expect(offerTyped("H", [])).toBe(false);
    expect(offerTyped("Gate 2, Brigade Gateway", [])).toBe(true);
  });

  it("keeps a picked place while only details are added to it", () => {
    const picked = { label: "Prestige Shantiniketan, Whitefield" };
    expect(keepsPlace("Tower 5, Flat 302, Prestige Shantiniketan, Whitefield", picked)).toBe(true);
    expect(keepsPlace("Prestige Shantiniketan, Whitefield, near gate 3", picked)).toBe(true);
    expect(keepsPlace("Prestige Shantiniketan", picked)).toBe(false);
    expect(keepsPlace("Anything", null)).toBe(false);
  });

  it("splits Google's postal address into street, city, state and PIN code", () => {
    // Shapes taken from Google's answers for two Bengaluru places.
    const component = (longText: string, ...types: string[]) => ({ longText, types });
    const plumeria = {
      formattedAddress: "Plumeria Street, Ramanashree California Gardens Layout, Bengaluru, Karnataka 560064, India",
      addressComponents: [
        component("Plumeria Street", "route"), component("Ramanashree California Gardens Layout", "neighborhood", "political"),
        component("Bengaluru", "locality", "political"), component("Bengaluru Urban", "administrative_area_level_3", "political"),
        component("Karnataka", "administrative_area_level_1", "political"), component("India", "country", "political"), component("560064", "postal_code"),
      ],
    };
    expect(addressFromGoogle(plumeria)).toEqual({
      full: "Plumeria Street, Ramanashree California Gardens Layout, Bengaluru, Karnataka 560064",
      street: "Plumeria Street, Ramanashree California Gardens Layout", locality: "Bengaluru", region: "Karnataka", postalCode: "560064",
    });
    const brigade = {
      formattedAddress: "Brigade Gateway, Brigade Gateway Resident Ln, Rajajinagar, Bengaluru, Karnataka 560055, India",
      addressComponents: [component("Bengaluru", "locality"), component("Karnataka", "administrative_area_level_1"), component("India", "country"), component("560055", "postal_code")],
    };
    expect(addressFromGoogle(brigade)?.street).toBe("Brigade Gateway, Brigade Gateway Resident Ln, Rajajinagar");
    expect(addressFromGoogle({ error: { code: 404 } })).toBeNull();
    expect(addressFromGoogle(null)).toBeNull();
  });
});
