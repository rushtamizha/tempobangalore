import { describe, expect, it } from "vitest";
import { capitalise, properCase, tidyView } from "@/modules/crm/pdf/tidy";
import type { DocView } from "@/modules/crm/pdf/types";

describe("printed capitals", () => {
  it("capitalises names and places typed all in lower case", () => {
    expect(properCase("rajakrishnan")).toBe("Rajakrishnan");
    expect(properCase("eswaran k")).toBe("Eswaran K");
    expect(properCase("theni to bangalore via dindigul")).toBe("Theni to Bangalore via Dindigul");
    expect(properCase("12, 4th cross, near bus stand\ntheni 625531")).toBe("12, 4th Cross, near Bus Stand\nTheni 625531");
    expect(properCase("st. mary's church")).toBe("St. Mary's Church");
  });

  it("leaves text typed with capitals, emails and links as they are", () => {
    expect(properCase("MG Road")).toBe("MG Road");
    expect(properCase("HSR LAYOUT")).toBe("HSR LAYOUT");
    expect(properCase("TTBooking.in")).toBe("TTBooking.in");
    expect(properCase("ravi@example.com")).toBe("ravi@example.com");
    expect(properCase("www.example.com")).toBe("www.example.com");
  });

  it("starts descriptions, notes and terms with a capital and keeps the rest", () => {
    expect(capitalise("extra km")).toBe("Extra km");
    expect(capitalise("toll and parking at actuals")).toBe("Toll and parking at actuals");
    expect(capitalise("8 hrs / 80 km")).toBe("8 hrs / 80 km");
    expect(capitalise("Driver allowance")).toBe("Driver allowance");
    expect(capitalise("ravi@example.com will confirm")).toBe("ravi@example.com will confirm");
  });

  it("tidies a document by what each value is", () => {
    const view = {
      supplier: { heading: "From", name: "Legal Name", rows: [["Business name", "Legal Name"]] },
      customer: { heading: "Bill to", name: "wepzite", rows: [["Company", "wepzite"], ["Contact person", "ram"], ["Email", "ram@wepzite.com"], ["State", "tamil nadu (33)"]] },
      trip: { heading: "Trip details", pairs: [["Starting location", "theni"], ["Pickup date and time", "12 Dec 2026, 9:00 am"], ["Inclusions", "driver and fuel"]] },
      vehicle: [["Registration number", "ka 01 ab 1234"], ["Driver", "ravi · +91 90000 11111"]],
      lines: [{ label: "extra km", detail: "62 km × ₹ 26", amount: 1612 }],
      notes: ["includes driver."],
      terms: ["payment before the trip."],
      signatory: { forName: "legal name", name: "", title: "Authorised signatory" },
    } as unknown as DocView;
    const v = tidyView(view);
    expect(v.customer?.name).toBe("Wepzite");
    expect(v.customer?.rows).toEqual([["Company", "Wepzite"], ["Contact person", "Ram"], ["Email", "ram@wepzite.com"], ["State", "Tamil Nadu (33)"]]);
    expect(v.trip.pairs).toEqual([["Starting location", "Theni"], ["Pickup date and time", "12 Dec 2026, 9:00 am"], ["Inclusions", "Driver and fuel"]]);
    expect(v.vehicle).toEqual([["Registration number", "KA 01 AB 1234"], ["Driver", "Ravi · +91 90000 11111"]]);
    expect(v.lines[0]).toMatchObject({ label: "Extra km", detail: "62 km × ₹ 26" });
    expect([v.notes, v.terms]).toEqual([["Includes driver."], ["Payment before the trip."]]);
    expect(v.signatory?.forName).toBe("Legal Name");
  });
});
