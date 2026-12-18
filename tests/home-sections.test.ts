import { describe, expect, it } from "vitest";
import { homeSections } from "@/modules/content/home-sections";
import type { HomeSection, HomeSectionKey } from "@/modules/content/types";

const section = (key: HomeSectionKey, sort_order: number, is_enabled = true, heading: string | null = key): HomeSection => ({
  key, is_enabled, sort_order, heading, subheading: null, background_image_url: null, display_style: "default", cta_label: null, cta_href: null, max_items: 8, config: {},
});
// The sections the live site has saved: none for the logos.
const live = [section("hero", 1), section("services", 2), section("fleet", 3), section("why_us", 4), section("faqs", 5), section("contact_cta", 6)];

describe("client logos on the home page", () => {
  it("show after Why book with us once a logo is published, with no section saved for them", () => {
    const shown = homeSections(live, true);
    expect(shown.map((s) => s.key)).toEqual(["hero", "services", "fleet", "why_us", "partners", "faqs", "contact_cta"]);
    expect(shown.find((s) => s.key === "partners")).toMatchObject({ heading: "Our clients", max_items: 12 });
  });

  it("stay out while no logo is published", () => {
    expect(homeSections(live, false).map((s) => s.key)).not.toContain("partners");
  });

  it("take the place and heading of a saved section, even one saved as off", () => {
    const saved = [...live, section("partners", 5.5, false, "Clients we drive for")];
    const shown = homeSections(saved, true);
    expect(shown.map((s) => s.key)).toEqual(["hero", "services", "fleet", "why_us", "faqs", "partners", "contact_cta"]);
    expect(shown.find((s) => s.key === "partners")!.heading).toBe("Clients we drive for");
  });

  it("keeps other sections that are off out of the page", () => {
    const shown = homeSections([...live, section("google_reviews", 4.2, false)], true);
    expect(shown.map((s) => s.key)).not.toContain("google_reviews");
  });

  it("goes last when the page has no Why book with us section", () => {
    const shown = homeSections(live.filter((s) => s.key !== "why_us"), true);
    expect(shown.at(-1)!.key).toBe("partners");
  });
});
