// Declarative admin resources. Each definition drives the list page, edit form, the strict Zod
// schema used on the server (unknown keys rejected → no mass assignment) and cache revalidation.
import { z } from "zod";
import type { Permission } from "@/modules/auth/permissions";

export type FieldType =
  | "text" | "textarea" | "richtext" | "number" | "money" | "boolean" | "select" | "multiselect" | "date" | "datetime"
  | "tags" | "relation" | "multirelation" | "image" | "json" | "repeater" | "slug" | "url";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  readOnly?: boolean;
  help?: string;
  options?: { value: string; label: string }[];
  relation?: { table: string; label: string; filter?: Record<string, string> };
  sub?: FieldDef[];
  min?: number;
  max?: number;
  maxLength?: number;
  section?: string;
  wide?: boolean;
}

export interface ResourceDef {
  key: string;
  table: string;
  title: string;
  singular: string;
  group: "Operations" | "Accounts" | "Fleet" | "Pricing" | "Content" | "SEO" | "Marketing" | "System";
  fields: FieldDef[];
  columns: string[];
  searchable: string[];
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[];
  dateField?: string;
  defaultSort: { column: string; ascending: boolean };
  tags: string[];
  /** Overrides the permission that comes from the menu group. */
  perm?: Permission;
  /** Starting values for a new record (override the shared defaults). */
  defaults?: Record<string, unknown>;
  canCreate?: boolean;
  canDelete?: boolean;
  readOnly?: boolean;
  previewable?: boolean;
  /** Rows this list leaves out, e.g. blog posts, which have their own editor. */
  exclude?: { column: string; value: string };
  /** Only rows where this column is empty ("null") or filled ("not_null"), e.g. own vehicles vs vendor vehicles. */
  scope?: { column: string; is: "null" | "not_null" };
}

/** Whether a row belongs to a scoped list (always true when the list has no scope). */
export function inScope(def: ResourceDef, row: Record<string, unknown> | null | undefined) {
  if (!def.scope || !row) return Boolean(row);
  const v = row[def.scope.column];
  return def.scope.is === "null" ? v == null : v != null;
}

const GROUP_PERM: Record<ResourceDef["group"], Permission> = {
  Operations: "crm", Accounts: "vendors", Fleet: "fleet", Pricing: "pricing", Content: "content", SEO: "content", Marketing: "content", System: "system",
};
/** The permission needed to list, open, save, delete or export records of this resource. */
export const resourcePerm = (def: ResourceDef): Permission => def.perm ?? GROUP_PERM[def.group];

const opts = (...v: string[]) => v.map((x) => ({ value: x, label: x.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) }));
const TRIP = opts("round_trip", "one_way", "local", "airport");
const MODEL = { table: "vehicle_models", label: "name" };
const effective: FieldDef[] = [
  { name: "effective_from", label: "Effective from", type: "date", required: true, section: "Validity" },
  { name: "effective_to", label: "Effective to", type: "date", help: "Leave empty for no end date", section: "Validity" },
  { name: "is_active", label: "Active (publicly used)", type: "boolean", section: "Validity" },
];
const order: FieldDef = { name: "sort_order", label: "Sort order", type: "number" };
const PRICING = ["pricing"];

export const RESOURCES: ResourceDef[] = [
  // ---------------------------------------------------------------- Operations
  {
    key: "enquiries", table: "enquiries", title: "Enquiries", singular: "Enquiry", group: "Operations",
    fields: [
      { name: "status", label: "Status", type: "select", options: opts("new", "contacted", "quoted", "converted", "closed", "spam"), required: true },
      { name: "next_follow_up_at", label: "Follow up", type: "datetime", readOnly: true },
      { name: "trip_type", label: "Trip type", type: "select", options: TRIP, readOnly: true },
      { name: "lead_id", label: "Guest", type: "relation", relation: { table: "guest_leads", label: "full_name" }, readOnly: true },
      { name: "pickup_address", label: "Pickup address", type: "text", readOnly: true },
      { name: "capacity", label: "Passengers", type: "number", readOnly: true },
      { name: "notes", label: "Guest notes", type: "textarea", readOnly: true },
      { name: "journey", label: "Journey", type: "json", readOnly: true, wide: true },
      { name: "created_at", label: "Received", type: "datetime", readOnly: true },
    ],
    columns: ["created_at", "lead_id", "trip_type", "pickup_address", "next_follow_up_at", "status"],
    searchable: ["pickup_address", "notes"],
    filters: [{ name: "status", label: "Status", options: opts("new", "contacted", "quoted", "converted", "closed", "spam") }, { name: "trip_type", label: "Trip", options: TRIP }],
    dateField: "created_at", defaultSort: { column: "created_at", ascending: false }, tags: [], canCreate: true,
  },
  {
    key: "customers", table: "guest_leads", title: "Customers / Guest Leads", singular: "Guest", group: "Operations",
    fields: [
      { name: "full_name", label: "Name", type: "text", required: true, maxLength: 80 },
      { name: "phone", label: "Mobile", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", maxLength: 120 },
      { name: "enquiry_count", label: "Enquiries", type: "number", readOnly: true },
      { name: "booking_count", label: "Bookings", type: "number", readOnly: true },
      { name: "last_seen_at", label: "Last activity", type: "datetime", readOnly: true },
    ],
    columns: ["full_name", "phone", "email", "enquiry_count", "booking_count", "last_seen_at"],
    searchable: ["full_name", "phone", "email"], dateField: "last_seen_at",
    defaultSort: { column: "last_seen_at", ascending: false }, tags: [], canCreate: false,
  },
  {
    key: "vendors", table: "vendors", title: "Vendors", singular: "Vendor", group: "Accounts", perm: "vendors",
    fields: [
      { name: "name", label: "Vendor or business name", type: "text", required: true, maxLength: 120 },
      { name: "contact_person", label: "Contact person", type: "text", maxLength: 80 },
      { name: "phone", label: "Phone", type: "text", maxLength: 20 },
      { name: "whatsapp", label: "WhatsApp", type: "text", maxLength: 20 },
      { name: "email", label: "Email", type: "text", maxLength: 120 },
      { name: "city", label: "City", type: "text", maxLength: 60 },
      { name: "address", label: "Address", type: "textarea", maxLength: 300, wide: true },
      { name: "gstin", label: "GSTIN", type: "text", maxLength: 15, section: "Tax and payment" },
      { name: "pan", label: "PAN", type: "text", maxLength: 10, section: "Tax and payment" },
      { name: "bank_details", label: "Bank account (name, number, IFSC)", type: "textarea", maxLength: 300, section: "Tax and payment" },
      { name: "upi_id", label: "UPI ID", type: "text", maxLength: 60, section: "Tax and payment" },
      { name: "is_active", label: "Active", help: "Shown when assigning new bookings.", type: "boolean", section: "Tax and payment" },
      { name: "notes", label: "Internal notes", type: "textarea", wide: true, section: "Tax and payment" },
    ],
    columns: ["name", "contact_person", "phone", "city", "is_active"], searchable: ["name", "contact_person", "phone", "city"],
    defaultSort: { column: "name", ascending: true }, tags: [], canDelete: true, defaults: { is_active: true },
  },
  {
    key: "drivers", table: "drivers", title: "Drivers", singular: "Driver", group: "Accounts", perm: "vendors",
    fields: [
      { name: "full_name", label: "Name", type: "text", required: true, maxLength: 80 },
      { name: "phone", label: "Phone", type: "text", required: true, maxLength: 20 },
      { name: "license_no", label: "Driving licence number", type: "text", maxLength: 30 },
      { name: "vendor_id", label: "Vendor", type: "relation", relation: { table: "vendors", label: "name" }, help: "Leave empty for your own driver." },
      { name: "is_active", label: "Active", help: "Offered when assigning trips.", type: "boolean" },
      { name: "notes", label: "Internal notes", type: "textarea", wide: true },
    ],
    columns: ["full_name", "phone", "vendor_id", "is_active"], searchable: ["full_name", "phone", "license_no"],
    defaultSort: { column: "full_name", ascending: true }, tags: [], canDelete: true, defaults: { is_active: true },
  },
  {
    key: "fleet-units", table: "vehicles", title: "Our vehicles", singular: "Vehicle", group: "Fleet",
    // Our own vehicles only; each vendor's vehicles are on that vendor's page.
    scope: { column: "vendor_id", is: "null" },
    fields: [
      { name: "model_id", label: "Model", type: "relation", relation: MODEL, required: true },
      { name: "registration_no", label: "Registration no.", type: "text", required: true, maxLength: 20 },
      { name: "status", label: "Status", type: "select", options: opts("active", "maintenance", "retired"), required: true },
      { name: "notes", label: "Notes", type: "textarea" },
    ],
    columns: ["registration_no", "model_id", "status"], searchable: ["registration_no"],
    filters: [{ name: "status", label: "Status", options: opts("active", "maintenance", "retired") }],
    defaultSort: { column: "registration_no", ascending: true }, tags: [], canDelete: true,
  },
  // ---------------------------------------------------------------- Fleet
  {
    key: "categories", table: "vehicle_categories", title: "Vehicle Categories", singular: "Category", group: "Fleet",
    fields: [
      { name: "name", label: "Name", type: "text", required: true, maxLength: 60 },
      { name: "slug", label: "Slug", type: "slug", required: true },
      { name: "seat_range", label: "Seat range label", type: "text", help: "e.g. 12 – 26 seats" },
      { name: "short_description", label: "Short description", type: "textarea", maxLength: 300 },
      { name: "description", label: "Description", type: "textarea", wide: true },
      { name: "image_url", label: "Image", type: "image" },
      { name: "is_published", label: "Published (visible on website)", type: "boolean" },
      order,
    ],
    columns: ["name", "slug", "seat_range", "is_published", "sort_order"], searchable: ["name", "slug"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["fleet", "home"],
  },
  {
    key: "vehicles", table: "vehicle_models", title: "Vehicles", singular: "Vehicle model", group: "Fleet",
    fields: [
      { name: "name", label: "Name", type: "text", required: true, maxLength: 80 },
      { name: "slug", label: "Slug", type: "slug", required: true },
      { name: "category_id", label: "Category", type: "relation", relation: { table: "vehicle_categories", label: "name" }, required: true },
      { name: "availability", label: "Availability", type: "select", options: [{ value: "available", label: "Available" }, { value: "enquiry_only", label: "Enquiry only" }, { value: "hidden", label: "Hidden" }], required: true },
      { name: "seats", label: "Seats", type: "number", required: true, min: 1, max: 80 },
      { name: "seating_layout", label: "Seating layout", type: "text" },
      { name: "is_ac", label: "AC", type: "boolean" },
      { name: "is_luxury", label: "Luxury", type: "boolean" },
      { name: "amenities", label: "Amenities", type: "tags" },
      { name: "inclusions", label: "Inclusions", type: "tags" },
      { name: "exclusions", label: "Exclusions", type: "tags" },
      { name: "description", label: "Description", type: "textarea", wide: true },
      order,
    ],
    columns: ["name", "category_id", "seats", "availability", "is_luxury"], searchable: ["name", "slug"],
    filters: [{ name: "availability", label: "Availability", options: [{ value: "available", label: "Available" }, { value: "enquiry_only", label: "Enquiry only" }, { value: "hidden", label: "Hidden" }] }],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["fleet", "pricing"],
  },
  {
    key: "vehicle-images", table: "vehicle_images", title: "Vehicle Images", singular: "Image", group: "Fleet",
    fields: [
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, required: true },
      { name: "url", label: "Image", type: "image", required: true },
      { name: "view", label: "View / angle", type: "select", required: true, options: opts("exterior", "interior", "seats", "luggage", "other"), help: "Groups photos into gallery tabs on the vehicle page" },
      { name: "alt", label: "Caption / alt text", type: "text", required: true, maxLength: 160, help: "e.g. \"Front three-quarter view\" or \"Pushback seats, rear\"" },
      { name: "width", label: "Width (px)", type: "number", required: true },
      { name: "height", label: "Height (px)", type: "number", required: true },
      order,
    ],
    columns: ["model_id", "view", "alt", "sort_order"], searchable: ["alt"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["fleet"], canDelete: true,
  },
  // ---------------------------------------------------------------- Pricing
  {
    key: "fare-rules", table: "fare_rules", title: "Km-based pricing", singular: "Km rate", group: "Pricing",
    fields: [
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, required: true },
      { name: "trip_type", label: "Trip type", type: "select", options: opts("round_trip", "one_way"), required: true },
      { name: "per_km", label: "Rate per km (₹)", type: "money", required: true, section: "Rates" },
      { name: "min_km_per_day", label: "Minimum km per day (round trip)", type: "number", section: "Rates" },
      { name: "min_km_one_way", label: "Minimum km (one way)", type: "number", section: "Rates" },
      { name: "driver_allowance_per_day", label: "Driver allowance / day (₹)", type: "money", section: "Rates" },
      { name: "night_allowance", label: "Night allowance / night (₹)", type: "money", section: "Rates" },
      { name: "extra_km_rate", label: "Extra km rate (₹)", type: "money", section: "Rates" },
      { name: "extra_hour_rate", label: "Extra hour rate (₹)", type: "money", section: "Rates" },
      { name: "tax_percent", label: "Tax %", type: "number", min: 0, max: 40, section: "Rates" },
      ...effective,
      { name: "notes", label: "Internal notes", type: "textarea" },
    ],
    columns: ["model_id", "trip_type", "per_km", "min_km_per_day", "effective_from", "is_active"], searchable: ["notes"],
    filters: [{ name: "trip_type", label: "Trip", options: opts("round_trip", "one_way") }],
    defaultSort: { column: "effective_from", ascending: false }, tags: PRICING, canDelete: true,
  },
  {
    key: "local-packages", table: "local_packages", title: "Hour-based packages", singular: "Hour package", group: "Pricing",
    fields: [
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, required: true },
      { name: "label", label: "Label", type: "text", required: true, help: "e.g. 8 hrs / 80 km. Must match a package in Settings → Booking." },
      { name: "hours", label: "Hours", type: "number", required: true },
      { name: "km", label: "Kilometres", type: "number", required: true },
      { name: "price", label: "Price (₹)", type: "money", required: true },
      { name: "extra_km_rate", label: "Extra km (₹)", type: "money" },
      { name: "extra_hour_rate", label: "Extra hour (₹)", type: "money" },
      { name: "tax_percent", label: "Tax %", type: "number" },
      ...effective, order,
    ],
    columns: ["model_id", "label", "price", "effective_from", "is_active"], searchable: ["label"],
    defaultSort: { column: "sort_order", ascending: true }, tags: PRICING, canDelete: true,
  },
  {
    key: "airports", table: "airports", title: "Airports", singular: "Airport", group: "Pricing",
    fields: [
      { name: "code", label: "IATA code", type: "text", required: true, maxLength: 8 },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "city", label: "City", type: "text", required: true },
      { name: "terminals", label: "Terminals", type: "tags" },
      { name: "is_active", label: "Active", type: "boolean" },
    ],
    columns: ["code", "name", "terminals", "is_active"], searchable: ["code", "name"],
    defaultSort: { column: "code", ascending: true }, tags: PRICING,
  },
  {
    key: "airport-pricing", table: "airport_fares", title: "Airport pricing", singular: "Airport fare", group: "Pricing",
    fields: [
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, required: true },
      { name: "airport_id", label: "Airport", type: "relation", relation: { table: "airports", label: "name" }, required: true },
      { name: "direction", label: "Direction", type: "select", options: opts("pickup", "drop"), required: true },
      { name: "price", label: "Transfer price (₹)", type: "money", required: true },
      { name: "included_km", label: "Included km", type: "number" },
      { name: "extra_km_rate", label: "Extra km (₹)", type: "money" },
      { name: "tax_percent", label: "Tax %", type: "number" },
      ...effective,
    ],
    columns: ["model_id", "airport_id", "direction", "price", "is_active"], searchable: [],
    filters: [{ name: "direction", label: "Direction", options: opts("pickup", "drop") }],
    defaultSort: { column: "created_at", ascending: false }, tags: PRICING, canDelete: true,
  },
  {
    key: "route-pricing", table: "route_fares", title: "Route Pricing", singular: "Route fare", group: "Pricing",
    fields: [
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, required: true },
      { name: "origin", label: "Origin", type: "text", required: true },
      { name: "destination", label: "Destination", type: "text", required: true },
      { name: "destination_aliases", label: "Destination aliases", type: "tags", help: "Alternate spellings matched in searches, e.g. mysuru" },
      { name: "distance_km", label: "One-way distance (km)", type: "number" },
      { name: "duration_text", label: "Drive time", type: "text" },
      { name: "distance_verified", label: "Distance verified", type: "boolean", help: "Only verified distances are used for pricing and shown publicly" },
      { name: "one_way_fare", label: "Fixed one-way fare (₹)", type: "money", help: "Optional; overrides per-km calculation for one-way trips" },
      { name: "permit_charge", label: "Permit charge (₹)", type: "money" },
      { name: "toll_included", label: "Tolls included", type: "boolean" },
      { name: "tax_percent", label: "Tax %", type: "number" },
      ...effective,
    ],
    columns: ["model_id", "destination", "distance_km", "one_way_fare", "is_active"], searchable: ["origin", "destination"],
    defaultSort: { column: "destination", ascending: true }, tags: PRICING, canDelete: true,
  },
  {
    key: "permits", table: "permit_charges", title: "Interstate Permits", singular: "Permit", group: "Pricing",
    fields: [
      { name: "state_name", label: "State", type: "text", required: true },
      { name: "model_id", label: "Vehicle (optional)", type: "relation", relation: MODEL, help: "Empty = all vehicles" },
      { name: "keywords", label: "Destination keywords", type: "tags", required: true },
      { name: "amount", label: "Amount (₹)", type: "money", required: true },
      { name: "is_active", label: "Active", type: "boolean" },
    ],
    columns: ["state_name", "model_id", "amount", "is_active"], searchable: ["state_name"],
    defaultSort: { column: "state_name", ascending: true }, tags: PRICING, canDelete: true,
  },
  {
    key: "discounts", table: "discount_rules", title: "Discounts & Coupons", singular: "Discount", group: "Pricing",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "code", label: "Coupon code", type: "text", help: "Leave empty for an automatic discount", maxLength: 30 },
      { name: "kind", label: "Type", type: "select", options: opts("percent", "flat"), required: true },
      { name: "value", label: "Value", type: "money", required: true },
      { name: "max_discount", label: "Max discount (₹)", type: "money" },
      { name: "min_fare", label: "Minimum fare (₹)", type: "money" },
      { name: "trip_types", label: "Trip types (empty = all)", type: "multiselect", options: TRIP },
      { name: "model_ids", label: "Vehicles (empty = all)", type: "multirelation", relation: MODEL },
      { name: "auto_apply", label: "Auto-apply (no code)", type: "boolean" },
      { name: "starts_at", label: "Starts", type: "datetime" },
      { name: "ends_at", label: "Ends", type: "datetime" },
      { name: "usage_limit", label: "Usage limit", type: "number" },
      { name: "used_count", label: "Times used", type: "number", readOnly: true },
      { name: "is_active", label: "Active", type: "boolean" },
    ],
    columns: ["name", "code", "kind", "value", "used_count", "is_active"], searchable: ["name", "code"],
    defaultSort: { column: "created_at", ascending: false }, tags: PRICING, canDelete: true,
  },
  // ---------------------------------------------------------------- Content
  {
    key: "services", table: "services", title: "Services", singular: "Service", group: "Content",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "slug", label: "Slug", type: "slug", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "image_url", label: "Image", type: "image" },
      { name: "link_href", label: "Link", type: "url", help: "Internal path such as /book?trip=round_trip" },
      { name: "is_published", label: "Published", type: "boolean" },
      order,
    ],
    columns: ["title", "is_published", "sort_order"], searchable: ["title"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["home"], canDelete: true,
  },
  {
    key: "pages", table: "pages", title: "SEO pages", singular: "Page", group: "SEO", previewable: true, exclude: { column: "type", value: "blog" },
    fields: [
      { name: "type", label: "Page type", type: "select", required: true, options: [
        { value: "vehicle_category", label: "Vehicle category landing" }, { value: "vehicle", label: "Vehicle page" },
        { value: "route", label: "City-to-city route" }, { value: "location", label: "Location landing" },
        { value: "service", label: "Service" }, { value: "custom", label: "Custom landing" }] },
      { name: "status", label: "Status", type: "select", required: true, options: opts("draft", "preview", "published", "unpublished") },
      { name: "title", label: "Title (internal & links)", type: "text", required: true, maxLength: 120 },
      { name: "slug", label: "URL slug", type: "slug", required: true, help: "The page lives at /slug. Blog posts are written under Content → Blog posts." },
      { name: "h1", label: "H1 heading", type: "text", required: true, maxLength: 140, section: "Content" },
      { name: "excerpt", label: "Excerpt", type: "textarea", maxLength: 300, section: "Content" },
      { name: "intro", label: "Introduction", type: "textarea", section: "Content" },
      { name: "body", label: "Body (H2/H3, paragraphs, lists)", type: "richtext", section: "Content", wide: true },
      { name: "hero_image_url", label: "Hero image", type: "image", section: "Content" },
      { name: "meta_title", label: "Meta title", type: "text", maxLength: 70, section: "SEO" },
      { name: "meta_description", label: "Meta description", type: "textarea", maxLength: 170, section: "SEO" },
      { name: "canonical_url", label: "Canonical URL", type: "url", section: "SEO" },
      { name: "og_image_url", label: "Open Graph image", type: "image", section: "SEO" },
      { name: "robots_index", label: "Allow indexing", type: "boolean", section: "SEO" },
      { name: "robots_follow", label: "Follow links", type: "boolean", section: "SEO" },
      { name: "structured_data", label: "Custom JSON-LD (optional)", type: "json", section: "SEO", wide: true },
      { name: "category_id", label: "Vehicle category", type: "relation", relation: { table: "vehicle_categories", label: "name" }, section: "Context" },
      { name: "model_id", label: "Vehicle", type: "relation", relation: MODEL, section: "Context" },
      { name: "prefill_trip_type", label: "Booking form trip type", type: "select", options: TRIP, section: "Context" },
      { name: "route_origin", label: "Route origin", type: "text", section: "Route" },
      { name: "route_destination", label: "Route destination", type: "text", section: "Route" },
      { name: "route_distance_km", label: "Distance (km)", type: "number", section: "Route" },
      { name: "route_duration_text", label: "Drive time", type: "text", section: "Route" },
      { name: "route_verified", label: "Distance & time verified", type: "boolean", section: "Route" },
      { name: "author_name", label: "Author", type: "text", section: "Blog" },
      { name: "tags", label: "Tags", type: "tags", section: "Blog" },
      { name: "show_in_directory", label: "Show in homepage/footer directories", type: "boolean", section: "Linking" },
      { name: "featured", label: "Featured", type: "boolean", section: "Linking" },
      { ...order, section: "Linking" },
    ],
    columns: ["title", "type", "slug", "status", "updated_at"], searchable: ["title", "slug", "h1"],
    filters: [
      { name: "type", label: "Type", options: opts("vehicle_category", "vehicle", "route", "location", "service", "custom") },
      { name: "status", label: "Status", options: opts("draft", "preview", "published", "unpublished") },
    ],
    dateField: "updated_at", defaultSort: { column: "updated_at", ascending: false }, tags: ["pages"], canDelete: true,
  },
  {
    key: "redirects", table: "redirects", title: "Redirects", singular: "Redirect", group: "SEO",
    fields: [
      { name: "from_path", label: "From path", type: "text", required: true, help: "Starts with /" },
      { name: "to_path", label: "To path or URL", type: "text", required: true },
      { name: "permanent", label: "Permanent (308)", type: "boolean" },
      { name: "is_active", label: "Active", type: "boolean" },
    ],
    columns: ["from_path", "to_path", "permanent", "is_active"], searchable: ["from_path", "to_path"],
    defaultSort: { column: "from_path", ascending: true }, tags: ["pages"], canDelete: true,
  },
  {
    key: "homepage", table: "homepage_sections", title: "Homepage Builder", singular: "Homepage section", group: "Content",
    fields: [
      { name: "key", label: "Section", type: "text", readOnly: true },
      { name: "is_enabled", label: "Enabled", type: "boolean" },
      { name: "sort_order", label: "Order", type: "number" },
      { name: "heading", label: "Heading", type: "text" },
      { name: "subheading", label: "Description", type: "textarea" },
      { name: "background_image_url", label: "Background image", type: "image" },
      { name: "display_style", label: "Display style", type: "select", options: opts("default", "compact", "grid", "carousel") },
      { name: "cta_label", label: "CTA label", type: "text" },
      { name: "cta_href", label: "CTA link", type: "url" },
      { name: "max_items", label: "Max items", type: "number", min: 1, max: 48 },
      { name: "config", label: "Advanced config", type: "json", wide: true, help: 'fleet: {"categories":["tempo-traveller"]} · seo_directory: {"types":["route","location"],"perType":8} · why_us: {"items":[{"title":"","body":""}]}' },
    ],
    columns: ["key", "heading", "is_enabled", "sort_order"], searchable: ["heading"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["home"], canCreate: false,
  },
  {
    key: "faqs", table: "faqs", title: "FAQs", singular: "FAQ", group: "Content",
    fields: [
      { name: "question", label: "Question", type: "text", required: true, maxLength: 200 },
      { name: "answer", label: "Answer", type: "textarea", required: true, maxLength: 2000 },
      { name: "page_id", label: "Page (empty = global FAQ)", type: "relation", relation: { table: "pages", label: "title" } },
      { name: "is_published", label: "Published", type: "boolean" },
      order,
    ],
    columns: ["question", "page_id", "is_published", "sort_order"], searchable: ["question", "answer"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["faqs", "pages"], canDelete: true,
  },
  {
    key: "testimonials", table: "testimonials", title: "Testimonials", singular: "Testimonial", group: "Marketing",
    fields: [
      { name: "customer_name", label: "Customer name", type: "text", required: true },
      { name: "location", label: "Location", type: "text" },
      { name: "trip_description", label: "Trip", type: "text" },
      { name: "quote", label: "Quote", type: "textarea", required: true },
      { name: "rating", label: "Rating (1–5)", type: "number", min: 1, max: 5 },
      { name: "source", label: "Source", type: "select", options: opts("direct", "google", "email", "whatsapp") },
      { name: "verified", label: "Verified real customer", type: "boolean", help: "Publish only genuine customer feedback with permission" },
      { name: "is_published", label: "Published", type: "boolean" },
      order,
    ],
    columns: ["customer_name", "source", "verified", "is_published"], searchable: ["customer_name", "quote"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["social"], canDelete: true,
  },
  {
    key: "partners", table: "partners", title: "Partners / Client Logos", singular: "Partner", group: "Marketing",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "logo_url", label: "Logo", type: "image", required: true },
      { name: "website_url", label: "Website", type: "url" },
      { name: "permission_confirmed", label: "Written permission to display logo", type: "boolean" },
      { name: "is_published", label: "Published", type: "boolean", help: "Requires permission confirmed" },
      order,
    ],
    columns: ["name", "permission_confirmed", "is_published"], searchable: ["name"],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["social"], canDelete: true,
  },
  {
    key: "navigation", table: "navigation_links", title: "Navigation", singular: "Link", group: "Content",
    fields: [
      { name: "location", label: "Location", type: "select", options: opts("header", "footer", "footer_legal"), required: true },
      { name: "group_label", label: "Footer column", type: "text" },
      { name: "label", label: "Label", type: "text", required: true },
      { name: "href", label: "Link", type: "url", required: true },
      { name: "is_published", label: "Published", type: "boolean" },
      order,
    ],
    columns: ["location", "group_label", "label", "href", "is_published"], searchable: ["label", "href"],
    filters: [{ name: "location", label: "Location", options: opts("header", "footer", "footer_legal") }],
    defaultSort: { column: "sort_order", ascending: true }, tags: ["nav"], canDelete: true,
  },
  {
    key: "newsletter", table: "newsletter_subscribers", title: "Newsletter Subscribers", singular: "Subscriber", group: "Marketing",
    fields: [
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "status", label: "Status", type: "select", options: opts("subscribed", "unsubscribed"), required: true },
      { name: "created_at", label: "Subscribed", type: "datetime", readOnly: true },
    ],
    columns: ["email", "status", "created_at"], searchable: ["email"], dateField: "created_at",
    filters: [{ name: "status", label: "Status", options: opts("subscribed", "unsubscribed") }],
    defaultSort: { column: "created_at", ascending: false }, tags: [], canCreate: false, canDelete: true,
  },
  // ---------------------------------------------------------------- System
  {
    key: "email-logs", table: "email_outbox", title: "Email Logs", singular: "Email", group: "System", readOnly: true,
    fields: [
      { name: "to_email", label: "To", type: "text", readOnly: true },
      { name: "subject", label: "Subject", type: "text", readOnly: true },
      { name: "template", label: "Template", type: "text", readOnly: true },
      { name: "status", label: "Status", type: "text", readOnly: true },
      { name: "attempts", label: "Attempts", type: "number", readOnly: true },
      { name: "last_error", label: "Last error", type: "textarea", readOnly: true },
      { name: "sent_at", label: "Sent", type: "datetime", readOnly: true },
      { name: "created_at", label: "Queued", type: "datetime", readOnly: true },
    ],
    columns: ["created_at", "to_email", "subject", "status", "attempts"], searchable: ["to_email", "subject"], dateField: "created_at",
    filters: [{ name: "status", label: "Status", options: opts("queued", "sending", "sent", "failed", "dead") }],
    defaultSort: { column: "created_at", ascending: false }, tags: [], canCreate: false,
  },
  {
    key: "audit-logs", table: "audit_logs", title: "Audit Logs", singular: "Audit entry", group: "System", readOnly: true,
    fields: [
      { name: "created_at", label: "When", type: "datetime", readOnly: true },
      { name: "actor_email", label: "Admin", type: "text", readOnly: true },
      { name: "action", label: "Action", type: "text", readOnly: true },
      { name: "entity", label: "Entity", type: "text", readOnly: true },
      { name: "entity_id", label: "Entity ID", type: "text", readOnly: true },
      { name: "ip", label: "IP", type: "text", readOnly: true },
      { name: "diff", label: "Changes", type: "json", readOnly: true, wide: true },
    ],
    columns: ["created_at", "actor_email", "action", "entity", "entity_id"], searchable: ["actor_email", "action", "entity", "entity_id"],
    dateField: "created_at", defaultSort: { column: "created_at", ascending: false }, tags: [], canCreate: false,
  },
];

export const getResource = (key: string) => RESOURCES.find((r) => r.key === key);

// ---------------------------------------------------------------------------
// Strict server-side schema from field definitions
// ---------------------------------------------------------------------------
const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const SAFE_URL = /^(\/(?!\/)[^\s]*|https:\/\/[^\s]+)$/;

function fieldSchema(f: FieldDef): z.ZodTypeAny {
  let s: z.ZodTypeAny;
  switch (f.type) {
    case "number":
    case "money": {
      let n = z.coerce.number({ invalid_type_error: "Enter a number" });
      if (f.min !== undefined) n = n.min(f.min);
      if (f.max !== undefined) n = n.max(f.max);
      if (f.type === "money") n = n.min(0).max(10_000_000);
      s = z.preprocess(emptyToNull, f.required ? n : n.nullable());
      return s;
    }
    case "boolean":
      return z.preprocess((v) => v === true || v === "true" || v === "on", z.boolean());
    case "select":
      s = z.enum(f.options!.map((o) => o.value) as [string, ...string[]]);
      break;
    case "multiselect":
      return z.array(z.enum(f.options!.map((o) => o.value) as [string, ...string[]])).default([]);
    case "tags":
      return z.array(z.string().trim().min(1).max(120)).max(50).default([]);
    case "relation":
      s = z.string().uuid("Select an option");
      break;
    case "multirelation":
      return z.array(z.string().uuid()).max(100).default([]);
    case "date":
      s = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date");
      break;
    case "datetime":
      s = z.string().datetime({ offset: true, message: "Invalid date/time" });
      break;
    case "slug":
      s = z.string().trim().toLowerCase().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/, "Use lowercase letters, numbers and hyphens");
      break;
    case "url":
    case "image":
      s = z.string().trim().max(1000).regex(SAFE_URL, "Use a relative path (/…) or https:// URL");
      break;
    case "json":
      return z.preprocess((v) => {
        if (typeof v !== "string") return v ?? null;
        if (!v.trim()) return null;
        try { return JSON.parse(v); } catch { return Symbol("invalid"); }
      }, z.union([z.record(z.unknown()), z.array(z.unknown()), z.null()], { errorMap: () => ({ message: "Invalid JSON" }) }));
    case "repeater":
      return z.array(z.object(Object.fromEntries((f.sub ?? []).map((sf) => [sf.name, fieldSchema(sf)]))).strict()).max(100).default([]);
    default:
      s = z.string().trim().max(f.maxLength ?? (f.type === "text" ? 300 : 50_000));
  }
  return f.required ? z.preprocess((v) => (typeof v === "string" ? v.trim() : v), s) : z.preprocess(emptyToNull, s.nullable());
}

export function resourceSchema(def: ResourceDef) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of def.fields) if (!f.readOnly) shape[f.name] = fieldSchema(f);
  return z.object(shape).strict();
}

export const sectionFieldSchema = fieldSchema;
