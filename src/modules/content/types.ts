export interface SiteSettings {
  name: string;
  legalName: string;
  domain: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: { street: string; locality: string; region: string; postalCode: string; country: string };
  geo: { lat: number; lng: number } | null;
  hours: string;
  socials: Partial<Record<"instagram" | "facebook" | "youtube" | "x", string>>;
  googleReviewsUrl: string;
  googleRating: { value: number; count: number; verifiedAt: string } | null;
  logoUrl: string;
  heroImageUrl: string;
  cancellationTerms: string;
  defaultInclusions: string[];
  defaultExclusions: string[];
}

/**
 * What the booking forms offer. The local packages are every hours and km pair priced on at least one vehicle
 * (Fleet → a vehicle → Local packages), so nothing here is set by hand. The booking limits (notice, how far ahead,
 * trip length) are fixed in BOOKING_RULES in src/modules/bookings/schemas.ts.
 */
export interface BookingSettings {
  localPackages: { label: string; hours: number; km: number }[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  /** The heading at the top of the category's page, written in the admin. Empty shows the name. */
  page_heading?: string | null;
  short_description: string | null;
  description: string | null;
  seat_range: string | null;
  image_url: string | null;
  sort_order: number;
}

export type VehicleImageView = "exterior" | "interior" | "seats" | "luggage" | "other";

export interface VehicleImage {
  url: string;
  alt: string;
  width: number;
  height: number;
  /** Which angle the photo shows; drives the gallery filter tabs. */
  view?: VehicleImageView;
}

export interface VehicleModel {
  id: string;
  category_id: string;
  slug: string;
  name: string;
  /** The heading at the top of the vehicle's page, written in the admin. Empty shows the name. */
  page_heading?: string | null;
  seats: number;
  seating_layout: string | null;
  is_ac: boolean;
  is_luxury: boolean;
  amenities: string[];
  inclusions: string[];
  exclusions: string[];
  description: string | null;
  availability: "available" | "enquiry_only" | "hidden";
  sort_order: number;
  images: VehicleImage[];
}

export interface Service {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  image_url: string | null;
  link_href: string | null;
}

export type HomeSectionKey =
  | "hero" | "services" | "fleet" | "why_us" | "testimonials" | "google_reviews" | "partners"
  | "faqs" | "seo_directory" | "contact_cta";

export interface HomeSection {
  key: HomeSectionKey;
  is_enabled: boolean;
  sort_order: number;
  heading: string | null;
  subheading: string | null;
  background_image_url: string | null;
  display_style: string;
  cta_label: string | null;
  cta_href: string | null;
  max_items: number;
  config: Record<string, unknown>;
}

export interface Faq { id: string; question: string; answer: string }
export interface Testimonial { id: string; customer_name: string; location: string | null; trip_description: string | null; quote: string; rating: number | null; source: string; verified: boolean }
export interface Partner { id: string; name: string; logo_url: string; website_url: string | null }
export interface NavLink { id: string; location: "header" | "footer" | "footer_legal"; group_label: string | null; label: string; href: string }
export interface Airport { code: string; name: string; terminals: string[] }

export type PageType = "vehicle_category" | "vehicle" | "route" | "location" | "service" | "blog" | "custom";

export interface PageSection {
  id: string;
  kind: string;
  heading: string | null;
  data: Record<string, unknown>;
  sort_order: number;
}

export interface CmsPage {
  id: string;
  type: PageType;
  slug: string;
  title: string;
  h1: string;
  excerpt: string | null;
  intro: string | null;
  body: string | null;
  hero_image_url: string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  robots_index: boolean;
  robots_follow: boolean;
  og_image_url: string | null;
  structured_data: Record<string, unknown> | null;
  category_id: string | null;
  model_id: string | null;
  route_origin: string | null;
  route_destination: string | null;
  route_distance_km: number | null;
  route_duration_text: string | null;
  route_verified: boolean;
  prefill_trip_type: "round_trip" | "one_way" | "local" | "airport" | null;
  author_name: string | null;
  tags: string[];
  status: string;
  published_at: string | null;
  updated_at: string;
  featured: boolean;
  /** Blog posts: the post's blocks as saved (read with readBlocks). Empty for older posts, which show `body`. */
  blocks?: unknown;
  sections: PageSection[];
  faqs: Faq[];
}

export type PageLink = Pick<CmsPage, "slug" | "title" | "type" | "excerpt" | "hero_image_url" | "published_at" | "updated_at" | "featured">;
