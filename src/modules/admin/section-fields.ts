import type { FieldDef } from "./resources";

/**
 * Blocks an SEO page can add below its main content (rendered by components/cms/sections.tsx).
 * Labels and descriptions are written for site owners, not developers.
 */
export const SECTION_KINDS: { kind: string; label: string; description: string; fields: FieldDef[] }[] = [
  { kind: "rich_text", label: "Text", description: "Headings, paragraphs, lists, links, tables and photos.", fields: [{ name: "html", label: "Text", type: "richtext" }] },
  { kind: "gallery", label: "Photo gallery", description: "A grid of photos.", fields: [
    { name: "images", label: "Photos", type: "repeater", sub: [{ name: "url", label: "Photo", type: "image" }, { name: "alt", label: "What the photo shows", type: "text" }] },
  ] },
  { kind: "pricing_table", label: "Fare table", description: "Live per-km rates, driver allowance and local packages.", fields: [
    { name: "categorySlug", label: "Vehicle type", type: "select", options: [] },
    { name: "modelSlugs", label: "Only these vehicles (optional)", type: "multiselect", options: [] },
  ] },
  { kind: "vehicle_cards", label: "Vehicle cards", description: "Vehicles with photo, seats and starting fare.", fields: [
    { name: "categorySlug", label: "Vehicle type", type: "select", options: [] },
    { name: "modelSlugs", label: "Only these vehicles (optional)", type: "multiselect", options: [] },
    { name: "minSeats", label: "At least this many seats", type: "number" },
    { name: "maxSeats", label: "At most this many seats", type: "number" },
  ] },
  { kind: "itinerary", label: "Trip stops", description: "Numbered stops along the way.", fields: [
    { name: "stops", label: "Stops", type: "repeater", sub: [{ name: "title", label: "Stop", type: "text" }, { name: "duration", label: "Time or duration", type: "text" }, { name: "description", label: "Description", type: "textarea" }] },
  ] },
  { kind: "attractions", label: "Places to visit", description: "Cards for sights near the destination.", fields: [
    { name: "items", label: "Places", type: "repeater", sub: [{ name: "name", label: "Name", type: "text" }, { name: "image", label: "Photo", type: "image" }, { name: "description", label: "Description", type: "textarea" }] },
  ] },
  { kind: "route_info", label: "Route facts", description: "Distance and drive time from Route details. Shows once you tick “Distance and time checked”.", fields: [] },
  { kind: "faq", label: "FAQs here", description: "Shows this page's FAQs at this point instead of at the end.", fields: [] },
  { kind: "internal_links", label: "Related links", description: "Buttons that open other pages on this site.", fields: [
    { name: "links", label: "Links", type: "repeater", sub: [{ name: "label", label: "Button text", type: "text" }, { name: "href", label: "Opens (e.g. /fleet/urbania)", type: "text" }] },
  ] },
  { kind: "cta", label: "Call to action", description: "A short message with a button, e.g. to the booking form.", fields: [
    { name: "title", label: "Heading", type: "text" }, { name: "body", label: "Text", type: "textarea" },
    { name: "label", label: "Button text", type: "text" }, { name: "href", label: "Button opens (e.g. /book)", type: "text" },
  ] },
  { kind: "benefits", label: "Benefits", description: "Short points, each with a tick.", fields: [
    { name: "items", label: "Points", type: "repeater", sub: [{ name: "title", label: "Title", type: "text" }, { name: "body", label: "Text", type: "textarea" }] },
  ] },
  { kind: "comparison", label: "Comparison table", description: "Compare options side by side.", fields: [
    { name: "columns", label: "Column headings", type: "tags" }, { name: "rows", label: "Rows", type: "json" },
  ] },
  { kind: "booking_form", label: "Booking form", description: "The booking form, filled in with this page's trip type and destination.", fields: [] },
];
