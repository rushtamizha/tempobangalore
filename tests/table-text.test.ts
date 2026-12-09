import { describe, expect, it } from "vitest";
import { tableToText, textToTable } from "@/modules/cms/table-text";

describe("table typed as text", () => {
  it("splits cells on | and takes the first line as the headings", () => {
    expect(textToTable("hi | i | am | jeeva\nNandi Hills | 60 km | 1.5 hours | Oct to Feb")).toEqual({
      columns: ["hi", "i", "am", "jeeva"],
      rows: [["Nandi Hills", "60 km", "1.5 hours", "Oct to Feb"]],
    });
  });

  it("skips blank lines and keeps empty cells in place", () => {
    expect(textToTable("A | B | C\n\n1 |  | 3\n")).toEqual({ columns: ["A", "B", "C"], rows: [["1", "", "3"]] });
  });

  it("reads Markdown tables and spreadsheet rows", () => {
    expect(textToTable("| Place | Distance |\n|---|:---:|\n| Coorg | 265 km |")).toEqual({ columns: ["Place", "Distance"], rows: [["Coorg", "265 km"]] });
    expect(textToTable("Place\tDistance\r\nCoorg\t265 km")).toEqual({ columns: ["Place", "Distance"], rows: [["Coorg", "265 km"]] });
  });

  it("keeps a line with no bars as a one-cell row", () => {
    expect(textToTable("Place | Note\nOoty")).toEqual({ columns: ["Place", "Note"], rows: [["Ooty"]] });
  });

  it("turns saved tables back into text, and empty tables into an empty box", () => {
    expect(tableToText(["Place", "Distance"], [["Coorg", "265 km"], ["Ooty", ""]])).toBe("Place | Distance\nCoorg | 265 km\nOoty | ");
    expect(tableToText(["", ""], [["", ""]])).toBe("");
    const text = "Place | Distance\nCoorg | 265 km";
    expect(tableToText(textToTable(text).columns, textToTable(text).rows)).toBe(text);
  });

  it("leaves bold, italic and links in cells alone", () => {
    expect(textToTable("Route | Fare\n**Coorg** | [see fares](/book)").rows).toEqual([["**Coorg**", "[see fares](/book)"]]);
  });
});
