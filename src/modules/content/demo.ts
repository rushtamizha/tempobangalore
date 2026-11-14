// Fallback content used ONLY when Supabase is not configured (local preview / CI builds).
// Mirrors supabase/seed.sql. No prices: pricing must come from the database.
import type { Airport, Category, Faq, HomeSection, NavLink, Service, SiteSettings, VehicleModel, BookingSettings } from "./types";

export const demoSettings: SiteSettings = {
  name: "TTBooking.in",
  legalName: "TTBooking.in",
  domain: "ttbooking.in",
  tagline: "Tempo Traveller & Force Urbania rentals in Bangalore",
  phone: "+91 00000 00000",
  whatsapp: "",
  email: "bookings@ttbooking.in",
  address: { street: "Update your street address in Admin → Settings", locality: "Bengaluru", region: "Karnataka", postalCode: "560001", country: "IN" },
  geo: null,
  hours: "Mon–Sun, 6:00 AM – 11:00 PM",
  socials: {},
  googleReviewsUrl: "",
  googleRating: null,
  logoUrl: "",
  heroImageUrl: "/images/hero.svg",
  cancellationTerms:
    "Free cancellation up to 48 hours before pickup. Cancellations within 48 hours may attract a charge of up to one day's minimum fare. Final terms are confirmed with your booking.",
  defaultInclusions: ["Fuel", "Vehicle cleaning"],
  defaultExclusions: ["Toll charges", "Parking fees", "State permit (unless stated)"],
};

export const demoBookingSettings: BookingSettings = {
  minLeadHours: 3,
  maxAdvanceDays: 365,
  maxTripDays: 30,
  localPackages: [
    { label: "4 hrs / 40 km", hours: 4, km: 40 },
    { label: "8 hrs / 80 km", hours: 8, km: 80 },
    { label: "12 hrs / 120 km", hours: 12, km: 120 },
  ],
};

export const demoCategories: Category[] = [
  { id: "c-tt", slug: "tempo-traveller", name: "Tempo Traveller", short_description: "Spacious, comfortable group travel for 12 to 26 passengers.", description: "Force Tempo Travellers suit family trips, weddings, pilgrimages and corporate outings from Bangalore. They come with pushback seats, generous luggage space and a professional driver.", seat_range: "12 – 26 seats", image_url: "/images/hero/tempo/tempo.webp", sort_order: 1 },
  { id: "c-ur", slug: "urbania", name: "Force Urbania", short_description: "Premium monocoque van with car-like comfort for 10 to 17 guests.", description: "Force Urbania has a premium cabin, individual AC vents, wide windows and a smooth ride. It suits executive groups, airport transfers and weekend getaways.", seat_range: "10 – 17 seats", image_url: "/images/hero/Urbania Minibus Fleet Showroom.png", sort_order: 2 },
];

const m = (id: string, cat: string, slug: string, name: string, seats: number, layout: string, lux: boolean, amenities: string[], avail: VehicleModel["availability"] = "available"): VehicleModel => ({
  id, category_id: cat, slug, name, seats, seating_layout: layout, is_ac: true, is_luxury: lux, amenities,
  inclusions: ["Fuel", "Driver"], exclusions: ["Tolls", "Parking", "Permits"], description: null, availability: avail, sort_order: seats,
  images: cat === "c-ur"
    ? [{ url: "/images/hero/Urbania Minibus Fleet Showroom.png", alt: "Force Urbania fleet", width: 1672, height: 941, view: "exterior" }]
    : [
      { url: "/images/hero/tempo/tempo.webp", alt: name, width: 2048, height: 1367, view: "exterior" },
      { url: "/images/hero/Urbania Minibus Fleet Showroom.png", alt: "Our fleet line-up", width: 1672, height: 941, view: "other" },
    ],
});

export const demoModels: VehicleModel[] = [
  m("m1", "c-tt", "12-seater-tempo-traveller", "12 Seater Tempo Traveller", 12, "1 × 1 pushback, 2 + 1 rows", false, ["Pushback seats", "AC", "Music system", "Charging points"]),
  m("m2", "c-tt", "17-seater-tempo-traveller", "17 Seater Tempo Traveller", 17, "2 + 1 pushback", false, ["Pushback seats", "AC", "Music system", "Luggage carrier"]),
  m("m3", "c-tt", "20-seater-tempo-traveller", "20 Seater Tempo Traveller", 20, "2 + 1 pushback", false, ["Pushback seats", "AC", "LED TV"]),
  m("m4", "c-tt", "26-seater-tempo-traveller", "26 Seater Tempo Traveller", 26, "2 + 1 pushback", false, ["Pushback seats", "AC"], "enquiry_only"),
  m("m5", "c-tt", "12-seater-luxury-tempo-traveller", "12 Seater Luxury Tempo Traveller", 12, "1 × 1 captain seats", true, ["Captain seats", "AC", "LED TV", "Ambient lighting"]),
  m("m6", "c-ur", "10-seater-urbania", "10 Seater Force Urbania", 10, "1 × 1 captain seats", true, ["Captain seats", "Individual AC vents", "USB charging"]),
  m("m7", "c-ur", "13-seater-urbania", "13 Seater Force Urbania", 13, "2 + 1 reclining", true, ["Reclining seats", "Individual AC vents", "USB charging"]),
  m("m8", "c-ur", "17-seater-urbania", "17 Seater Force Urbania", 17, "2 + 1 reclining", true, ["Reclining seats", "Individual AC vents"]),
];

export const demoServices: Service[] = [
  { id: "s1", slug: "weddings-family-events", title: "Weddings & Family Events", description: "Coordinated group transport for guests, family and the baraat.", image_url: "/images/svc-weddings.svg", link_href: "/book?trip=round_trip" },
  { id: "s2", slug: "corporate-transportation", title: "Corporate Transportation", description: "Employee shuttles, offsites and client visits with dependable drivers and clean vehicles.", image_url: "/images/svc-corporate.svg", link_href: "/contact" },
  { id: "s3", slug: "outstation-trips", title: "Outstation Trips", description: "Round trips and one-way drops from Bangalore to destinations across South India.", image_url: "/images/svc-outstation.svg", link_href: "/book?trip=round_trip" },
  { id: "s4", slug: "weekend-getaways", title: "Weekend Getaways", description: "Coorg, Chikmagalur, Ooty and more. Relax while we handle the road.", image_url: "/images/svc-weekend.svg", link_href: "/book?trip=round_trip" },
  { id: "s5", slug: "airport-local", title: "Airport Transfers & Local Sightseeing", description: "Kempegowda Airport pickups and drops, plus hourly local packages around Bangalore.", image_url: "/images/svc-airport.svg", link_href: "/book?trip=airport" },
];

const hs = (key: HomeSection["key"], sort: number, heading: string | null, extra: Partial<HomeSection> = {}): HomeSection => ({
  key, is_enabled: true, sort_order: sort, heading, subheading: null, background_image_url: null, display_style: "default",
  cta_label: null, cta_href: null, max_items: 6, config: {}, ...extra,
});

export const demoHomeSections: HomeSection[] = [
  hs("hero", 1, "Tempo Traveller & Urbania Rental in Bangalore", { subheading: "Book comfortable group travel for outstation trips, weddings, airport transfers and local sightseeing." }),
  hs("services", 2, "What you can book with us", { subheading: "Open a service to see its vehicles, fares and FAQs.", max_items: 5 }),
  hs("fleet", 3, "Explore Our Fleet & Tariff", { subheading: "Transparent per-km rates and local packages, set by our team.", cta_label: "View full fleet", cta_href: "/fleet", config: { categories: ["tempo-traveller", "urbania"] } }),
  hs("why_us", 4, "Why choose TTBooking.in", { config: { items: [
    { title: "Transparent pricing", body: "Every fare is calculated from our published tariff, and you see inclusions and exclusions before you submit." },
    { title: "No advance payment to request", body: "Submit a booking request for free. Our team confirms availability before anything is final." },
    { title: "Well-kept vehicles", body: "Tempo Travellers and Urbanias are cleaned and checked before every trip." },
    { title: "Local Bangalore team", body: "Talk to people who know the routes, the traffic and the destinations." },
  ] } }),
  hs("testimonials", 5, "What our travellers say"),
  hs("faqs", 8, "Frequently asked questions"),
  hs("seo_directory", 9, "Popular routes & services"),
  hs("newsletter", 10, "Get travel ideas & seasonal offers", { is_enabled: false, subheading: "One email a month at most. Unsubscribe anytime." }),
  hs("contact_cta", 11, "Planning a group trip?", { is_enabled: false, subheading: "Tell us where you are going and we will suggest the right vehicle.", cta_label: "Start booking", cta_href: "/book" }),
];

export const demoFaqs: Faq[] = [
  { id: "f1", question: "Do I need to pay online to book?", answer: "No. Submit a booking request without any payment. Our team reviews availability and confirms your booking by phone and email." },
  { id: "f2", question: "Are toll and parking charges included?", answer: "Toll, parking and state entry permits are usually excluded unless the fare breakdown says otherwise. You can see exactly what is included before you submit." },
  { id: "f3", question: "How is the outstation fare calculated?", answer: "Round trips are charged per kilometre with a minimum distance per day, plus a daily driver allowance. The full formula is shown in your fare breakdown." },
  { id: "f4", question: "Can I change or cancel my booking?", answer: "Yes. Contact us with your booking reference. Cancellation terms are shown on the review page before you submit." },
];

const nl = (location: NavLink["location"], label: string, href: string, group_label: string | null = null): NavLink => ({ id: `${location}-${href}`, location, label, href, group_label });
export const demoNav: NavLink[] = [
  nl("header", "Home", "/"), nl("header", "Fleet", "/fleet"), nl("header", "Tempo Traveller", "/fleet/tempo-traveller"),
  nl("header", "Urbania", "/fleet/urbania"), nl("header", "Blog", "/blog"), nl("header", "Contact", "/contact"),
  nl("footer", "About & Contact", "/contact", "Company"), nl("footer", "Blog", "/blog", "Company"),
  nl("footer", "Tempo Traveller", "/fleet/tempo-traveller", "Fleet"), nl("footer", "Force Urbania", "/fleet/urbania", "Fleet"),
  nl("footer_legal", "Privacy Policy", "/privacy-policy"), nl("footer_legal", "Terms & Cancellation", "/terms"),
];

export const demoAirports: Airport[] = [{ code: "BLR", name: "Kempegowda International Airport, Bengaluru", terminals: ["Terminal 1", "Terminal 2"] }];
