import "server-only";
import { unstable_cache } from "next/cache";
import { publicClient } from "@/lib/supabase/public";
import { istDate } from "@/lib/utils";
import { packageChoices, type PricingData } from "@/modules/fares/engine";
import * as demo from "./demo";
import type {
  Airport, BookingSettings, Category, CmsPage, Faq, HomeSection, NavLink, PageLink, PageType, Partner, Service,
  SiteSettings, Testimonial, VehicleModel,
} from "./types";

// All public reads go through the anon client (RLS: published rows only) and are cached with tags.
// Admin mutations call revalidateTag(...) from src/modules/admin/revalidate.ts.

export const TAGS = {
  settings: "settings",
  fleet: "fleet",
  pricing: "pricing",
  pages: "pages",
  home: "home",
  nav: "nav",
  faqs: "faqs",
  social: "social",
} as const;

const REVALIDATE = 3600;

function cached<A extends unknown[], R>(fn: (...a: A) => Promise<R>, key: string, tags: string[]) {
  return unstable_cache(fn, [key], { tags, revalidate: REVALIDATE });
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Failed to load ${what}: ${res.error.message}`);
  return res.data as T;
}

// The booking forms' local packages come from the vehicles' tariff (Fleet → a vehicle → Local packages), hence the
// pricing tag: saving a vehicle's packages updates every form. The demo list only fills in before any vehicle has one.
export const getSettings = cached(async (): Promise<{ site: SiteSettings; booking: BookingSettings }> => {
  const db = publicClient();
  if (!db) return { site: demo.demoSettings, booking: demo.demoBookingSettings };
  const [res, pricing] = await Promise.all([db.from("settings").select("key, value").eq("key", "site"), getPricing()]);
  const rows = must(res, "settings") as { key: string; value: unknown }[];
  const site = rows.find((r) => r.key === "site")?.value as Record<string, unknown> | undefined;
  const offered = packageChoices(pricing.localPackages, istDate(new Date()));
  return {
    site: { ...demo.demoSettings, ...site } as SiteSettings,
    booking: { localPackages: offered.length ? offered : demo.demoBookingSettings.localPackages },
  };
}, "settings", [TAGS.settings, TAGS.pricing]);

export const getFleet = cached(async (): Promise<{ categories: Category[]; models: VehicleModel[] }> => {
  const db = publicClient();
  if (!db) return { categories: demo.demoCategories, models: demo.demoModels };
  const [cats, models] = await Promise.all([
    // Whole rows: both tables hold only what the website shows, and a new column such as the page heading comes through.
    db.from("vehicle_categories").select("*").order("sort_order"),
    db.from("vehicle_models").select("*, images:vehicle_images(url, alt, width, height, view, sort_order)").order("sort_order"),
  ]);
  type Img = VehicleModel["images"][number] & { sort_order: number };
  const ms = must(models, "vehicles") as (Omit<VehicleModel, "images"> & { images: Img[] })[];
  for (const m of ms) m.images.sort((a, b) => a.sort_order - b.sort_order);
  return { categories: must(cats, "categories"), models: ms };
}, "fleet", [TAGS.fleet]);

export const getPricing = cached(async (): Promise<PricingData> => {
  const db = publicClient();
  const empty: PricingData = { fareRules: [], routeFares: [], localPackages: [], airportFares: [], permits: [], discounts: [] };
  if (!db) return empty;
  const [fr, rf, lp, af, pc] = await Promise.all([
    db.from("fare_rules").select("*"),
    db.from("route_fares").select("*"),
    db.from("local_packages").select("*").order("sort_order"),
    db.from("airport_fares").select("*, airport:airports(code)"),
    db.from("permit_charges").select("*"),
  ]);
  const num = (rows: Record<string, unknown>[], keys: string[]) =>
    rows.map((r) => {
      const o = { ...r };
      for (const k of keys) if (o[k] !== null && o[k] !== undefined) o[k] = Number(o[k]);
      return o;
    });
  return {
    fareRules: num(must(fr, "fare rules"), ["per_km", "driver_allowance_per_day", "night_allowance", "extra_km_rate", "extra_hour_rate", "tax_percent"]),
    routeFares: num(must(rf, "route fares"), ["permit_charge"]),
    localPackages: num(must(lp, "local packages"), ["price", "extra_km_rate", "extra_hour_rate", "tax_percent"]),
    // Airport transfers are priced by km range (Airport prices in the admin), from the road between the airport and
    // the customer's place.
    airportFares: num(
      (must(af, "airport fares") as Record<string, unknown>[]).map(({ airport, ...r }) => ({ ...r, airport_code: (airport as { code: string } | null)?.code ?? "" })),
      ["price", "included_km", "extra_km_rate", "tax_percent"],
    ),
    permits: num(must(pc, "permits"), ["amount"]),
    // Discounts are private (coupon codes) and loaded server-side only at calculation time.
    discounts: [],
  } as unknown as PricingData;
}, "pricing", [TAGS.pricing]);

export const getAirports = cached(async (): Promise<Airport[]> => {
  const db = publicClient();
  if (!db) return demo.demoAirports;
  return must(await db.from("airports").select("code, name, terminals").order("code"), "airports");
}, "airports", [TAGS.pricing]);

export const getHomeSections = cached(async (): Promise<HomeSection[]> => {
  const db = publicClient();
  if (!db) return demo.demoHomeSections;
  return must(await db.from("homepage_sections").select("*").order("sort_order"), "homepage");
}, "home", [TAGS.home]);

export const getServices = cached(async (): Promise<Service[]> => {
  const db = publicClient();
  if (!db) return demo.demoServices;
  return must(await db.from("services").select("id, slug, title, description, image_url, link_href").order("sort_order"), "services");
}, "services", [TAGS.home]);

export const getNavigation = cached(async (): Promise<NavLink[]> => {
  const db = publicClient();
  if (!db) return demo.demoNav;
  return must(await db.from("navigation_links").select("id, location, group_label, label, href").order("sort_order"), "navigation");
}, "nav", [TAGS.nav]);

export const getGlobalFaqs = cached(async (): Promise<Faq[]> => {
  const db = publicClient();
  if (!db) return demo.demoFaqs;
  return must(await db.from("faqs").select("id, question, answer").is("page_id", null).order("sort_order"), "faqs");
}, "faqs", [TAGS.faqs]);

export const getTestimonials = cached(async (): Promise<Testimonial[]> => {
  const db = publicClient();
  if (!db) return [];
  return must(await db.from("testimonials").select("id, customer_name, location, trip_description, quote, rating, source, verified").order("sort_order"), "testimonials");
}, "testimonials", [TAGS.social]);

export const getPartners = cached(async (): Promise<Partner[]> => {
  const db = publicClient();
  if (!db) return [];
  return must(await db.from("partners").select("id, name, logo_url, website_url").order("sort_order"), "partners");
}, "partners", [TAGS.social]);

const LINK_COLS = "slug, title, type, excerpt, hero_image_url, published_at, updated_at, featured";

export const getPageLinks = cached(async (types?: PageType[]): Promise<PageLink[]> => {
  const db = publicClient();
  if (!db) return [];
  let q = db.from("pages").select(LINK_COLS).eq("show_in_directory", true).order("featured", { ascending: false }).order("sort_order");
  // Vehicle type and vehicle pages have no address of their own, so they never appear in link lists.
  q = types?.length ? q.in("type", types) : q.not("type", "in", "(vehicle_category,vehicle)");
  return must(await q, "page links");
}, "page-links", [TAGS.pages]);

export const getAllPublishedPaths = cached(async (): Promise<{ slug: string; type: PageType; updated_at: string; robots_index: boolean }[]> => {
  const db = publicClient();
  if (!db) return [];
  return must(await db.from("pages").select("slug, type, updated_at, robots_index"), "paths");
}, "page-paths", [TAGS.pages]);

const PAGE_COLS = "*, sections:page_sections(id, kind, heading, data, sort_order), faqs(id, question, answer, sort_order)";

function shapePage(p: Record<string, unknown>): CmsPage {
  const page = p as unknown as CmsPage & { faqs: (Faq & { sort_order: number })[] };
  page.sections = [...(page.sections ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  page.faqs = [...(page.faqs ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return page;
}

export const getPublishedPage = cached(async (slug: string): Promise<CmsPage | null> => {
  const db = publicClient();
  if (!db) return null;
  const { data, error } = await db.from("pages").select(PAGE_COLS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? shapePage(data) : null;
}, "page", [TAGS.pages]);

/** Draft preview: bypasses RLS via service role but requires the page's secret preview token. */
export async function getPreviewPage(slug: string, token: string): Promise<CmsPage | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { serviceClient } = await import("@/lib/supabase/admin");
  const { data } = await serviceClient().from("pages").select(PAGE_COLS).eq("slug", slug).eq("preview_token", token).maybeSingle();
  return data ? shapePage(data) : null;
}

export const getRedirect = cached(async (path: string) => {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.from("redirects").select("to_path, permanent").eq("from_path", path).maybeSingle();
  return data as { to_path: string; permanent: boolean } | null;
}, "redirect", [TAGS.pages]);

/** Optional CMS page attached to a fleet category or vehicle model (extra SEO content, FAQs, sections). */
export const getContextPage = cached(async (field: "category_id" | "model_id", id: string, type: PageType): Promise<CmsPage | null> => {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.from("pages").select(PAGE_COLS).eq(field, id).eq("type", type).limit(1).maybeSingle();
  return data ? shapePage(data) : null;
}, "context-page", [TAGS.pages]);
