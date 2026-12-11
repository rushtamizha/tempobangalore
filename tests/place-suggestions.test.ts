import { describe, expect, it } from "vitest";
import { MAX_SUGGESTIONS, keepsPlace, localMatches, offerTyped, suggestionsFromGoogle } from "@/components/booking/place-suggestions";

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
});
