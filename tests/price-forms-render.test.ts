import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DriverForm, type DriverValue } from "@/components/admin/crm/driver-form";
import { VendorForm } from "@/components/admin/crm/vendor-form";
import { blankPrices, emptyFleetItem } from "@/modules/crm/vendor-fleet";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, replace() {}, push() {} }) }));
vi.mock("@/modules/crm/actions/drivers", () => ({ saveDriverAction: vi.fn() }));
vi.mock("@/modules/crm/actions/vendors", () => ({ saveVendorAction: vi.fn(), verifyVendorPhotoAction: vi.fn() }));

const MODEL = "4f1c2b8e-0000-4000-8000-000000000001";
const VENDOR = "4f1c2b8e-0000-4000-8000-0000000000a1";
const models = [{ id: MODEL, name: "12 Seater Tempo Traveller", seats: 12 }];
const vendors = [{ id: VENDOR, name: "Sri Travels", is_active: true }];
const packages = [{ label: "8 hrs / 80 km", hours: 8, km: 80 }];
const vehicle = {
  key: "v1", id: null, model_id: MODEL, registration_no: "KA 01 AB 1234", status: "active" as const, ...blankPrices(),
  round_trip: { id: "r1", per_km: 18, min_km_per_day: 250, driver_allowance_per_day: 300, night_allowance: null },
};
const driver = (patch: Partial<DriverValue>): DriverValue =>
  ({ full_name: "Ravi Kumar", phone: "9876543210", license_no: "", vendor_id: "", is_active: true, notes: "", vehicles: [vehicle], ...patch });
const render = (initial: DriverValue) =>
  renderToStaticMarkup(h(DriverForm, { id: null, initial, models, vendors, known: [], canOwnVehicles: true, packages }));

describe("driver form prices", () => {
  it("shows the four kinds of trip on our own driver's vehicle, with saved prices filled in", () => {
    const html = render(driver({}));
    for (const t of ["Prices", "Outstation round trip", "Outstation one way", "Local packages", "Airport transfer", "8 hrs / 80 km"]) expect(html).toContain(t);
    expect(html).toMatch(/id="[^"]*vehicles\.0\.round_trip\.per_km"[^>]*value="18"|value="18"[^>]*id="[^"]*vehicles\.0\.round_trip\.per_km"/);
  });

  it("points a vendor's driver to the vendor's prices instead", () => {
    const html = render(driver({ vendor_id: VENDOR }));
    expect(html).toContain("Prices for this vehicle come from the vendor, Sri Travels.");
    expect(html).not.toContain("Outstation round trip");
  });
});

describe("vendor form prices", () => {
  it("shows the same four kinds of trip on a vehicle type, with saved prices filled in", () => {
    const item = { ...emptyFleetItem("m1", MODEL), round_trip: { id: "r1", per_km: 22, min_km_per_day: 250, driver_allowance_per_day: 300, night_allowance: null } };
    const initial = {
      name: "Sri Travels", contact_person: "", phone: "", whatsapp: "", email: "", city: "", address: "", gstin: "", pan: "", bank_details: "",
      upi_id: "", is_active: true, notes: "", fleet: [item],
    };
    const html = renderToStaticMarkup(h(VendorForm, { id: null, initial, models, packages, canUpload: false }));
    for (const t of ["What the vendor charges us for this vehicle", "Outstation round trip", "Local packages", "Airport transfer", "8 hrs / 80 km"]) expect(html).toContain(t);
    expect(html).toMatch(/id="[^"]*fleet\.0\.round_trip\.per_km"[^>]*value="22"|value="22"[^>]*id="[^"]*fleet\.0\.round_trip\.per_km"/);
  });
});
