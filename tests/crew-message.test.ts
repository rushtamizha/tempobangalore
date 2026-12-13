import { describe, expect, it } from "vitest";
import { crewMessage, whatsappLink } from "@/modules/crm/shared";

const trip = {
  reference: "TTB-2412-0007",
  guest: "Anitha Rao, 9876543210",
  lines: ["Outstation trip, 12 Seater Tempo Traveller", "Pickup: 20 Dec 2026, 6:00 am", "Pickup address: Yelahanka New Town, Bengaluru", "To: Ooty", "Return: 22 Dec 2026, 9:00 pm"],
};

describe("the trip on WhatsApp for the driver and the vendor", () => {
  it("greets them, lists the trip, the vehicle and the driver, and ends with the guest's contact", () => {
    expect(crewMessage("Hi Ravi", trip, { vehicle: "KA 01 AB 1234", driverName: "Ravi", driverPhone: "9123456780" })).toBe([
      "Hi Ravi, trip TTB-2412-0007",
      "Outstation trip, 12 Seater Tempo Traveller",
      "Pickup: 20 Dec 2026, 6:00 am",
      "Pickup address: Yelahanka New Town, Bengaluru",
      "To: Ooty",
      "Return: 22 Dec 2026, 9:00 pm",
      "Vehicle: KA 01 AB 1234",
      "Driver: Ravi, 9123456780",
      "Guest: Anitha Rao, 9876543210",
    ].join("\n"));
  });

  it("leaves out a vehicle or driver that isn't set yet, and never carries a price", () => {
    const text = crewMessage("Hi Sri Balaji Travels", trip, { vehicle: "", driverName: null });
    expect(text).not.toMatch(/Vehicle:|Driver:|₹/);
    expect(text.split("\n").at(-1)).toBe("Guest: Anitha Rao, 9876543210");
  });

  it("opens a chat with an Indian mobile number and the text filled in", () => {
    const url = whatsappLink("98765 43210", crewMessage("Hi Ravi", trip, {}));
    expect(url.startsWith("https://wa.me/919876543210?text=Hi%20Ravi%2C%20trip%20TTB-2412-0007%0A")).toBe(true);
  });
});
