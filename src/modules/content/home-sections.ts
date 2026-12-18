import type { HomeSection } from "./types";

/** The client logo strip when no section is saved for it. */
const LOGOS: HomeSection = {
  key: "partners", is_enabled: true, sort_order: 0, heading: "Our clients", subheading: null, background_image_url: null,
  display_style: "default", cta_label: null, cta_href: null, max_items: 12, config: {},
};

/**
 * The home page sections to draw, in order. Client logos show whenever one is published in Admin → Marketing →
 * Partners / Client Logos, which is the only switch the admin has for them: in the place a saved section gives them
 * (even one saved as off), otherwise straight after Why book with us and the reviews under it.
 */
export function homeSections(sections: HomeSection[], hasLogos: boolean): HomeSection[] {
  const shown = sections.filter((s) => s.is_enabled && s.key !== "partners");
  if (hasLogos) {
    const saved = sections.find((s) => s.key === "partners");
    const whyUs = shown.find((s) => s.key === "why_us");
    const place = saved ? saved.sort_order : whyUs ? whyUs.sort_order + 0.5 : Math.max(0, ...shown.map((s) => s.sort_order)) + 1;
    shown.push({ ...LOGOS, ...saved, heading: saved?.heading || LOGOS.heading, is_enabled: true, sort_order: place });
  }
  return shown.sort((a, b) => a.sort_order - b.sort_order);
}
