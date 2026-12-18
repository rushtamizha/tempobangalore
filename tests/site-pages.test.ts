import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { adminNav } from "@/components/admin/nav";
import { FareBreakdown } from "@/components/booking/fare-breakdown";
import { RouteCard } from "@/components/booking/route-card";
import { FareExample } from "@/components/info/fare-example";
import { TariffTable } from "@/components/cms/tariff-table";
import { VehiclePricing } from "@/components/fleet/vehicle-pricing";
import { footerColumns, Footer } from "@/components/site/footer";
import type { Journey } from "@/modules/bookings/schemas";
import { addressLine } from "@/modules/content/placeholders";
import { cancellationRule, seatSpan, seatsText } from "@/modules/content/policy";
import { COMPANY_LINKS, POLICY_LINKS } from "@/modules/content/site-links";
import { isSitePageSlug } from "@/modules/content/site-pages";
import type { Category, NavLink, Service, SiteSettings, VehicleModel } from "@/modules/content/types";
import { tripPairs, type TripSource } from "@/modules/crm/documents/model";
import { OUTSTATION_NOTE, quotationNote } from "@/modules/crm/shared";
import { calculateFare, type PricingData } from "@/modules/fares/engine";
import { tableRoute } from "@/modules/fares/road-table";

// Nothing here animates, and the library's two packages don't load together outside the site's own build.
vi.mock("framer-motion", () => ({ AnimatePresence: () => null, LazyMotion: () => null, m: {}, domAnimation: {}, useReducedMotion: () => true }));

const category = (slug: string, name: string, seat_range: string | null = null): Category =>
  ({ id: slug, slug, name, short_description: null, description: null, seat_range, image_url: null, sort_order: 0 });
const link = (label: string, href: string, location: NavLink["location"] = "footer", group_label: string | null = null): NavLink => ({ id: href, location, group_label, label, href });
const model: VehicleModel = {
  id: "m1", category_id: "c1", slug: "13-seater", name: "13 Seater Tempo Traveller", seats: 13, seating_layout: null, is_ac: true, is_luxury: false,
  amenities: [], inclusions: [], exclusions: [], description: null, availability: "available", sort_order: 0, images: [],
};
const pricing: PricingData = {
  fareRules: [{ id: "r1", model_id: "m1", trip_type: "round_trip", per_km: 40, min_km_per_day: 0, driver_allowance_per_day: 500, night_allowance: 300, extra_km_rate: null, extra_hour_rate: null, tax_percent: 0, effective_from: "2026-01-01", effective_to: null, is_active: true }],
  routeFares: [], localPackages: [], airportFares: [], permits: [], discounts: [],
};
const journey: Journey = { tripType: "round_trip", pickup: { label: "Koramangala, Bengaluru" }, destination: { label: "Chennai" }, pickupAt: "2026-12-20T06:00", returnAt: "2026-12-21T20:00" };

describe("menus and footer", () => {
  it("has a page behind every company and policy link", () => {
    const own = ["/contact", "/blog"]; // these two have routes of their own
    for (const { href } of [...COMPANY_LINKS, ...POLICY_LINKS]) expect(own.includes(href) || isSitePageSlug(href.slice(1)), href).toBe(true);
  });

  it("lists the vehicle types on the site now, and every company page and policy", () => {
    const columns = footerColumns([], [], [category("tempo-traveller", "Tempo Traveller")]);
    expect(columns.map((c) => c.title)).toEqual(["Fleet", "Company", "Policies"]);
    expect(columns[0]!.links.map((l) => l.href)).toEqual(["/fleet/tempo-traveller", "/fleet"]);
    expect(columns[1]!.links.map((l) => l.label)).toEqual(["About Us", "Contact Us", "Blogs", "Book online"]);
    expect(columns[2]!.links.map((l) => l.label)).toEqual(["Pricing Policy", "Cancellation Policy", "Terms & Conditions", "Privacy Policy"]);
  });

  it("drops saved links to the fleet, shows no link twice and keeps the rest", () => {
    const saved = [
      link("26 Seater", "/vehicles/26-seater-tempo-traveller", "footer", "Fleet"), link("Old type", "/fleet/gone"), link("Contact", "/contact", "footer", "Company"),
      link("Terms", "/terms", "footer_legal"), link("Airport taxi", "/airport-taxi", "footer", "Company"), link("GST rules", "/gst-rules", "footer_legal"), link("Partner login", "/partners"),
    ];
    const services = [{ id: "s", slug: "s", title: "Outstation Trips", description: null, image_url: null, link_href: "/services/outstation" }] as Service[];
    const columns = footerColumns(saved, services, []);
    const hrefs = columns.flatMap((c) => c.links.map((l) => l.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.filter((x) => /^\/(vehicles|fleet\/)/.test(x))).toEqual([]);
    expect(columns.find((c) => c.title === "Company")!.links.at(-1)).toEqual({ label: "Airport taxi", href: "/airport-taxi" });
    expect(columns.find((c) => c.title === "Policies")!.links.at(-1)).toEqual({ label: "GST rules", href: "/gst-rules" });
    expect(columns.at(-1)).toEqual({ title: "Links", links: [{ label: "Partner login", href: "/partners" }] });
  });

  it("links the developer's badge to their website in a new tab", () => {
    const site = { name: "TTBooking.in", legalName: "TTBooking.in", tagline: "", logoUrl: "", phone: "+91 1", email: "a@b.in", hours: "24/7", socials: {}, address: { street: "", locality: "Bengaluru", region: "Karnataka", postalCode: "560064", country: "IN" } } as unknown as SiteSettings;
    const html = renderToStaticMarkup(h(Footer, { site, links: [] }));
    expect(html).toMatch(/<a href="https:\/\/www\.wepzite\.in\/" target="_blank"[^>]*>.*Website developed by.*Wepzite\.in/);
  });
});

describe("facts on the company and policy pages", () => {
  it("reads the free period and the charge from the cancellation terms in Settings", () => {
    const terms = "Free cancellation up to 48 hours before pickup. Cancellations within 48 hours may attract a charge of up to one day's minimum fare. Final terms are confirmed with your booking.";
    expect(cancellationRule(terms)).toEqual({ hours: 48, charge: "one day's minimum fare" });
    expect(cancellationRule("Free cancellation up to 24 hours before pickup.")).toBeNull(); // no charge stated, so nothing is made up
    expect(cancellationRule("Call us to cancel.")).toBeNull();
  });

  it("counts passenger seats only, and leaves hidden vehicles out", () => {
    const range = (seat_range: string | null) => ({ seat_range });
    expect(seatSpan([range("9-19"), range("45+1 Bharat Benz, 49+1 Volvo")], [{ seats: 12, availability: "available" }, { seats: 4, availability: "hidden" }])).toEqual([9, 49]);
    expect(seatSpan([range(null)], [])).toBeNull();
    expect(seatsText("9-19")).toBe("9–19 seats");
    expect(seatsText("45+1 Bharat Benz")).toBe("45+1 Bharat Benz");
  });

  it("writes the address on one line without a doubled comma", () => {
    expect(addressLine({ street: "B 6/2, Plumeria Street, Yelahanka, ", locality: "Bengaluru", region: "Karnataka", postalCode: "560064" })).toBe("B 6/2, Plumeria Street, Yelahanka, Bengaluru, Karnataka 560064");
  });
});

describe("the outstation fare a customer sees", () => {
  const stops = tableRoute("Bengaluru", "Chennai")!;
  const route = { ...stops, minutes: null, source: "table" as const, line: null };
  const fare = calculateFare({ journey, modelId: "m1", pricing, distanceKm: 341 });

  it("is the road there and back at the vehicle's rate, without the extras", () => {
    expect(fare).toMatchObject({ kind: "priced", total: 27_280 });
  });

  it("shows the road one way and never the doubled distance", () => {
    const screens = {
      breakdown: renderToStaticMarkup(h(FareBreakdown, { fare })),
      card: renderToStaticMarkup(h(RouteCard, { journey, route })),
      policy: renderToStaticMarkup(h(FareExample, { models: [model], pricing })),
    };
    for (const [screen, html] of Object.entries(screens)) {
      const text = html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      expect(text, screen).toContain("341 km");
      expect(text, screen).not.toMatch(/\b682\b/);
      expect(text, screen).toMatch(/bata/i);
      expect(text, screen).toMatch(/toll/i);
    }
    expect(screens.policy).toContain("₹27,280");
    expect(screens.breakdown).toContain("₹27,280");
  });

  it("says how the fare is confirmed when the road couldn't be measured, with the least it can cost", () => {
    const far = { ...journey, destination: { label: "Kotagiri" } };
    const card = renderToStaticMarkup(h(RouteCard, { journey: far, route: null }));
    expect(card).toContain("Koramangala, Bengaluru");
    expect(card).toContain("Kotagiri");
    expect(card).toContain("We confirm the distance");
    expect(card).toContain("https://www.google.com/maps/dir/?");
    const withMinimum: PricingData = { ...pricing, fareRules: [{ ...pricing.fareRules[0]!, per_km: 25, min_km_per_day: 300 }] };
    const fare = calculateFare({ journey: { ...far, pickupAt: "2026-12-25T02:00", returnAt: "2026-12-27T23:00" }, modelId: "m1", pricing: withMinimum, distanceKm: null });
    const panel = renderToStaticMarkup(h(FareBreakdown, { fare })).replace(/<[^>]+>/g, " ");
    expect(panel).toContain("₹22,500"); // three days at 300 km a day, ₹25 a km
    expect(panel).toContain("for at least 900 km");
    expect(panel).toMatch(/bata, toll, parking and state permit/);
  });

  it("points a trip inside Bengaluru to a local trip or an airport transfer", () => {
    const inCity = { ...journey, pickup: { label: "Marathahalli, Bengaluru" }, destination: { label: "Kempegowda International Airport, Bengaluru" } };
    const card = renderToStaticMarkup(h(RouteCard, { journey: inCity, route: null }));
    expect(card).toContain("Both places are in Bengaluru");
    expect(card).toContain('href="/book?trip=local"');
    expect(card).toContain('href="/book?trip=airport"');
  });

  it("draws no route for a local trip", () => {
    const local = { tripType: "local", pickup: { label: "Indiranagar" }, packageKey: "8-80", pickupAt: "2026-12-20T06:00" } as unknown as Journey;
    expect(renderToStaticMarkup(h(RouteCard, { journey: local, route }))).toBe("");
  });
});

describe("quotations", () => {
  it("says what an outstation price leaves out, and nothing for other trips", () => {
    expect(quotationNote("round_trip")).toBe(OUTSTATION_NOTE);
    for (const s of ["local", "airport", "package", null]) expect(quotationNote(s)).toBe("");
  });

  it("prints the road one way, and what the fare covers only once the trip has been driven", () => {
    const trip: TripSource = {
      serviceType: "round_trip", journey, tripDetails: {}, pickupAddress: "", startAt: "2026-12-20T00:30:00Z", endAt: "2026-12-21T14:30:00Z", passengers: 12,
      fare: { includedKm: 682, distanceKm: 341, extraKmRate: 40, extraHourRate: null },
    };
    const before = Object.fromEntries(tripPairs(trip));
    expect(before["Distance by road"]).toBe("341 km one way");
    expect(before).not.toHaveProperty("Kilometres included");
    const after = Object.fromEntries(tripPairs({ ...trip, startKm: 1000, endKm: 1750 }));
    expect(after).toMatchObject({ "Kilometres included": "682 km, both ways", "Kilometres travelled": "750 km" });
    expect(String(after["Extra kilometres"])).toBe("68");
  });
});

describe("admin menu", () => {
  it("has no pricing section: prices are set on each vehicle", () => {
    const groups = adminNav("owner");
    const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) })).filter((g) => g.items.length);
    expect(shown.map((g) => g.group)).not.toContain("Pricing");
    expect(groups.flatMap((g) => g.items.map((i) => i.key)).filter((k) => ["fare-rules", "local-packages"].includes(k))).toEqual([]);
    expect(shown.find((g) => g.group === "Fleet")!.items[0]).toMatchObject({ label: "Our vehicles", href: "/admin/fleet" });
  });

  it("lists airport prices and state permits under Fleet", () => {
    const fleet = adminNav("owner").find((g) => g.group === "Fleet")!.items.filter((i) => !i.hidden);
    expect(fleet.map((i) => [i.label, i.href])).toEqual([
      ["Our vehicles", "/admin/fleet"], ["Vehicle Categories", "/admin/categories"],
      ["Airport prices", "/admin/airport-pricing"], ["State permits", "/admin/permits"],
    ]);
  });
});

describe("airport prices and state permits on the site", () => {
  const range = (direction: "pickup" | "drop", included_km: number, price: number) => ({
    id: `${direction}-${included_km}`, model_id: "m1", airport_code: "BLR", direction, price, included_km, extra_km_rate: null, tax_percent: 0,
    effective_from: "2026-01-01", effective_to: null, is_active: true,
  });
  const priced: PricingData = {
    ...pricing,
    airportFares: [range("pickup", 200, 2000), range("pickup", 100, 1000), range("drop", 100, 1000), range("drop", 200, 2000)],
    permits: [{ id: "tn", model_id: null, state_name: "Tamil Nadu", keywords: ["Chennai"], amount: 1500, is_active: true }],
  };
  const text = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("shows each km range once, nearest first, and says the permit is in the fare", () => {
    const card = text(renderToStaticMarkup(h(VehiclePricing, { modelId: "m1", pricing: priced })));
    expect(card).toMatch(/Up to 100 km ₹1,000 .*100 to 200 km ₹2,000/);
    expect(card).not.toMatch(/Drop to|Pickup from/);
    expect(card).toContain("Not in the fare, except the Tamil Nadu permit");
  });

  it("adds the permit to the worked example and to the tariff note", () => {
    const example = text(renderToStaticMarkup(h(FareExample, { models: [model], pricing: priced })));
    expect(example).toContain("Tamil Nadu permit ₹1,500");
    expect(example).toContain("₹28,780"); // 341 km there and back at ₹40, and the permit
    expect(example).toContain("Driver bata, toll and parking are paid on top.");
    const table = text(renderToStaticMarkup(h(TariffTable, { models: [model], pricing: priced })));
    expect(table).toContain("permits for states other than Tamil Nadu are extra");
    const road = { ...tableRoute("Bengaluru", "Chennai")!, minutes: null, source: "table" as const, line: null };
    expect(text(renderToStaticMarkup(h(RouteCard, { journey, route: road, permitInFare: true })))).toContain("Not included: driver bata, toll and parking");
  });
});
