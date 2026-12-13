import { describe, expect, it } from "vitest";
import { textBlocks } from "@/lib/text-blocks";

describe("plain text typed in the admin", () => {
  it("keeps the paragraphs and turns bullet lines into a list", () => {
    const text = "Experience premium group travel.\n\nAvailable configurations:\n\n• 45+1 Seater Bharat Benz Luxury Bus\n• 49+1 Seater Volvo Multi Axle Luxury Bus\n\nBook from Bangalore.";
    expect(textBlocks(text)).toEqual([
      { kind: "p", lines: ["Experience premium group travel."] },
      { kind: "p", lines: ["Available configurations:"] },
      { kind: "ul", items: ["45+1 Seater Bharat Benz Luxury Bus", "49+1 Seater Volvo Multi Axle Luxury Bus"] },
      { kind: "p", lines: ["Book from Bangalore."] },
    ]);
  });

  it("keeps line breaks inside a paragraph, whatever the line ending", () => {
    expect(textBlocks("Line one\r\nLine two\rLine three")).toEqual([{ kind: "p", lines: ["Line one", "Line two", "Line three"] }]);
  });

  it("keeps one list across blank lines and starts a new one after a paragraph", () => {
    expect(textBlocks("- Fuel\n\n- Driver\nToll extra\n* Parking")).toEqual([
      { kind: "ul", items: ["Fuel", "Driver"] },
      { kind: "p", lines: ["Toll extra"] },
      { kind: "ul", items: ["Parking"] },
    ]);
  });

  it("makes numbered lines a numbered list and leaves seat counts alone", () => {
    expect(textBlocks("1. Pick the vehicle\n2) Send the trip\n45+1 seats")).toEqual([
      { kind: "ol", items: ["Pick the vehicle", "Send the trip"] },
      { kind: "p", lines: ["45+1 seats"] },
    ]);
  });

  it("gives nothing for empty text", () => {
    expect(textBlocks(null)).toEqual([]);
    expect(textBlocks("  \n \n")).toEqual([]);
  });
});
