import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryCard } from "@/components/fleet/category-card";
import { ResultsView, type Result } from "@/components/booking/results-view";
import { FleetRow } from "@/components/home/fleet-row";
import { categoryCardData } from "@/modules/content/category-cards";
import { faresOnRequest, seatOptions, shownModels } from "@/modules/content/fleet";
import type { Category, VehicleModel } from "@/modules/content/types";
import type { FareResult, PricingData } from "@/modules/fares/engine";

const queries = vi.hoisted(() => ({ getFleet: vi.fn(), getPricing: vi.fn() }));
vi.mock("@/modules/content/queries", () => queries);
// The real result card animates with framer-motion, which doesn't load under vitest's node environment.
vi.mock("@/components/booking/vehicle-card", () => ({
  VehicleResultCard: ({ model }: { model: { name: string } }) => h("article", null, model.name),
}));

const cat = (slug: string, name: string, seat_range: string | null, sort_order: number): Category =>
  ({ id: `c-${slug}`, slug, name, short_description: `${name} for group trips`, description: null, seat_range, image_url: null, sort_order });
const model = (id: string, category: Category, seats: number, availability: VehicleModel["availability"] = "available"): VehicleModel => ({
  id, category_id: category.id, slug: id, name: `${seats} Seater ${category.name}`, seats, seating_layout: null, is_ac: true,
  is_luxury: false, amenities: [], inclusions: [], exclusions: [], description: null, availability, sort_order: seats, images: [],
});

const tempo = cat("tempo-traveller", "Tempo Traveller", "12+1 & 16+1", 1);
const urbania = cat("urbania", "Urbania", null, 2);
const miniBus = cat("mini-bus", "Mini Bus", "21+1, 25+1 & 33+1", 3);
const luxuryBus = cat("luxury-bus", "Luxury Bus", "45+1 Bharat Benz, 45+1 Volvo Single Axle, 49+1 Volvo Multi Axle", 4);
const categories = [tempo, urbania, miniBus, luxuryBus];
const models = [model("tt12", tempo, 12), model("tt16", tempo, 16), model("tt20", tempo, 20, "hidden"), model("ur10", urbania, 10, "hidden")];

const rule = (model_id: string, per_km: number) =>
  ({ model_id, trip_type: "round_trip", per_km, min_km_per_day: 250, driver_allowance_per_day: 300, is_active: true, effective_from: "2026-01-01", effective_to: null });
const pkg = (model_id: string, price: number) =>
  ({ model_id, label: "8 hrs / 80 km", hours: 8, km: 80, price, is_active: true, effective_from: "2026-01-01", effective_to: null });
const pricing = {
  fareRules: [rule("tt12", 22), rule("tt16", 25)], localPackages: [pkg("tt12", 3500), pkg("tt16", 3200)],
  routeFares: [], airportFares: [], permits: [], discounts: [],
} as unknown as PricingData;

describe("which categories and seats the site offers", () => {
  it("leaves hidden vehicles out of a category", () => {
    expect(shownModels(tempo, models).map((m) => m.id)).toEqual(["tt12", "tt16"]);
  });

  it("gives fares on request for a category with no vehicle on the site, hidden ones included", () => {
    expect(faresOnRequest(tempo, models)).toBe(false);
    expect(faresOnRequest(urbania, models)).toBe(true);
    expect(faresOnRequest(miniBus, models)).toBe(true);
  });

  it("offers the vehicles' seats, or the numbers in the seat range when there is no vehicle", () => {
    expect(seatOptions(tempo, models)).toEqual([12, 16]);
    expect(seatOptions(miniBus, models)).toEqual([21, 25, 33]);
    expect(seatOptions(luxuryBus, models)).toEqual([45, 49]);
    expect(seatOptions(urbania, models)).toEqual([]);
  });
});

describe("vehicle type cards", () => {
  it("works out the lowest fares from the tariff", () => {
    const card = categoryCardData(tempo, models, pricing, "2026-12-11");
    expect(card).toMatchObject({ slug: "tempo-traveller", seatRange: "12+1 & 16+1", perKmFrom: 22, localFrom: { label: "8 hrs / 80 km", price: 3200 } });
    expect(card.models.map((m) => m.seats)).toEqual([12, 16]);
  });

  it("shows seats, tariff and a View tariff button for a type with vehicles", () => {
    const html = renderToStaticMarkup(h(CategoryCard, { card: categoryCardData(tempo, models, pricing, "2026-12-11") }));
    for (const t of ["Choose seating", "12 seater", "16 seater", "View tariff", "2 models"]) expect(html).toContain(t);
    expect(html).not.toContain("Ask for a fare");
  });

  it("shows the seat range, fares on request and Ask for a fare for a type with no vehicle yet", () => {
    const card = categoryCardData(miniBus, models, pricing, "2026-12-11");
    expect(card).toMatchObject({ perKmFrom: null, localFrom: null, models: [] });
    const html = renderToStaticMarkup(h(CategoryCard, { card }));
    for (const t of ["Mini Bus", "21+1, 25+1 &amp; 33+1", "On request", "Ask for a fare", 'href="/fleet/mini-bus#tariff"']) expect(html).toContain(t);
    expect(html).not.toContain("Choose seating");
    expect(html).not.toContain("View tariff");
  });
});

describe("home page row of vehicle types", () => {
  it("starts with the first cards, counts all of them and holds a place for the rest", () => {
    const initial = categories.slice(0, 3).map((c) => categoryCardData(c, models, pricing, "2026-12-11"));
    const html = renderToStaticMarkup(h(FleetRow, { initial, total: 4, batch: 3 }));
    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(3);
    for (const t of ['aria-label="1 of 4"', 'aria-label="3 of 4"', "Tempo Traveller", "Mini Bus", "min-h-96"]) expect(html).toContain(t);
    expect(html).not.toContain("Luxury Bus");
  });

  it("has no placeholder once every card is in", () => {
    const initial = categories.slice(0, 2).map((c) => categoryCardData(c, models, pricing, "2026-12-11"));
    const html = renderToStaticMarkup(h(FleetRow, { initial, total: 2, batch: 3 }));
    expect(html).not.toContain("min-h-96");
  });
});

describe("the next cards for the home page row", () => {
  beforeEach(() => {
    queries.getFleet.mockResolvedValue({ categories, models });
    queries.getPricing.mockResolvedValue(pricing);
  });
  const get = async (query: string) => {
    const { GET } = await import("@/app/api/fleet/categories/route");
    const { NextRequest } = await import("next/server");
    const res = await GET(new NextRequest(`http://localhost/api/fleet/categories${query}`));
    return { res, body: (await res.json()) as { cards: { slug: string }[]; total: number } };
  };

  it("returns the asked-for batch and the total", async () => {
    const { res, body } = await get("?from=2&limit=3");
    expect(res.status).toBe(200);
    expect(body.total).toBe(4);
    expect(body.cards.map((c) => c.slug)).toEqual(["mini-bus", "luxury-bus"]);
    expect(res.headers.get("cache-control")).toContain("s-maxage");
  });

  it("falls back to safe numbers for bad input", async () => {
    expect((await get("?from=-5&limit=abc")).body.cards.map((c) => c.slug)).toEqual(["tempo-traveller", "urbania", "mini-bus"]);
    expect((await get("?from=1&limit=999")).body.cards).toHaveLength(3);
    expect((await get("?from=40")).body.cards).toEqual([]);
  });
});

describe("results for a class with no vehicle yet", () => {
  const priced: FareResult = { kind: "priced", total: 9000 } as unknown as FareResult;
  const results: Result[] = [{ model: models[0]!, fare: priced }];
  const render = (initialClass: string) =>
    renderToStaticMarkup(h(ResultsView, { results, categories, initialClass, phone: "+91 99006 10570" }));

  it("says the fare is on request, offers a call and keeps the chosen class in the switcher", () => {
    const html = render("mini-bus");
    for (const t of ["Mini Bus fares are on request", "We have your trip details.", 'href="tel:+919900610570"', "Compare other vehicles"]) expect(html).toContain(t);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Mini Bus</);
    expect(html).not.toContain("No vehicle in this class");
  });

  it("lists the vehicles as before for a priced class", () => {
    const html = render("tempo-traveller");
    expect(html).not.toContain("fares are on request");
    expect(html).not.toContain(">Mini Bus<");
  });
});
