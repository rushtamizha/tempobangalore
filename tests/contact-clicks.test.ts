import { beforeEach, describe, expect, it, vi } from "vitest";
import { contactKind } from "@/modules/analytics/contact-links";
import { classifySource, deviceOf, isBot, placeFromHeaders, placeLabel } from "@/modules/analytics/sources";
import { ipKey, visitorHash } from "@/modules/analytics/visitor";
import { enquirySchema, bookingRequestSchema } from "@/modules/bookings/schemas";
import { signSession } from "@/modules/auth/session";

// ---------------------------------------------------------------- mocks for the route
let current = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => current,
  cookies: async () => ({
    get: (k: string) => {
      const v = new RegExp(`(?:^|;\\s*)${k}=([^;]+)`).exec(current.get("cookie") ?? "")?.[1];
      return v ? { value: decodeURIComponent(v) } : undefined;
    },
  }),
}));
vi.mock("@/lib/env", () => ({ env: {}, isSupabaseConfigured: true }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/modules/auth/credentials", () => ({ adminConfig: () => ({ sessionSecret: "s".repeat(40) }) }));
const upsert = vi.fn<(row: Record<string, unknown>, opts: unknown) => Promise<{ error: null }>>(async () => ({ error: null }));
vi.mock("@/lib/supabase/admin", () => ({ serviceClient: () => ({ from: () => ({ upsert }) }) }));

const { POST } = await import("@/app/api/track/contact/route");

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function press(body: unknown, extra: Record<string, string> = {}) {
  current = new Headers({
    host: "ttbooking.in", origin: "https://ttbooking.in", "sec-fetch-site": "same-origin", "x-forwarded-for": "203.0.113.7",
    "user-agent": IPHONE, "x-vercel-ip-city": "Bengaluru", "x-vercel-ip-country": "IN", "x-vercel-ip-country-region": "KA", ...extra,
  });
  return POST(new Request("https://ttbooking.in/api/track/contact", { method: "POST", headers: current, body: typeof body === "string" ? body : JSON.stringify(body) }));
}

beforeEach(() => upsert.mockClear());

describe("which links are contact buttons", () => {
  it("counts tel: links and WhatsApp chats with a number, not shares or other links", () => {
    expect(contactKind("tel:+919876543210")).toBe("call");
    expect(contactKind("TEL:080 1234 5678")).toBe("call");
    expect(contactKind("https://wa.me/919876543210")).toBe("whatsapp");
    expect(contactKind("https://wa.me/919876543210?text=Hi")).toBe("whatsapp");
    expect(contactKind("https://api.whatsapp.com/send?phone=919876543210")).toBe("whatsapp");
    expect(contactKind("https://wa.me/?text=Read%20this")).toBeNull();
    expect(contactKind("mailto:hello@ttbooking.in")).toBeNull();
    expect(contactKind("https://ttbooking.in/contact")).toBeNull();
    expect(contactKind("not a link")).toBeNull();
  });
});

describe("where a visit came from", () => {
  it("names search engines, apps and social sites", () => {
    expect(classifySource({ referrer: "https://www.google.com/" }).source).toBe("Google search");
    expect(classifySource({ referrer: "https://www.google.co.in/" }).source).toBe("Google search");
    expect(classifySource({ referrer: "https://www.google.com/maps/place/x" }).source).toBe("Google Maps");
    expect(classifySource({ referrer: "https://maps.google.com/" }).source).toBe("Google Maps");
    expect(classifySource({ referrer: "android-app://com.google.android.googlequicksearchbox/" }).source).toBe("Google search");
    expect(classifySource({ referrer: "android-app://com.example.app/" })).toEqual({ source: "An Android app", campaign: null, referrerHost: "com.example.app" });
    expect(classifySource({ referrer: "https://l.instagram.com/" }).source).toBe("Instagram");
    expect(classifySource({ referrer: "https://lm.facebook.com/" }).source).toBe("Facebook");
    expect(classifySource({ referrer: "https://www.justdial.com/Bangalore/x" })).toEqual({ source: "Justdial", campaign: null, referrerHost: "justdial.com" });
    expect(classifySource({ referrer: "https://blog.example.org/post" })).toEqual({ source: "blog.example.org", campaign: null, referrerHost: "blog.example.org" });
  });

  it("puts ad tags ahead of the referring site", () => {
    expect(classifySource({ referrer: "https://www.google.com/", gclid: true }).source).toBe("Google Ads");
    expect(classifySource({ utmSource: "google", utmMedium: "cpc", utmCampaign: "Ooty tour" })).toMatchObject({ source: "Google Ads", campaign: "Ooty tour" });
    expect(classifySource({ utmSource: "ig", utmMedium: "paid_social" }).source).toBe("Instagram Ads");
    expect(classifySource({ utmSource: "gmb" }).source).toBe("Google Business Profile");
    expect(classifySource({ utmSource: "PosterQR" }).source).toBe("PosterQR");
    expect(classifySource({ fbclid: true }).source).toBe("Facebook or Instagram");
    expect(classifySource({ referrer: "https://l.instagram.com/", fbclid: true }).source).toBe("Instagram");
  });

  it("calls it Direct with no referrer, or when the referrer is this website", () => {
    expect(classifySource({}).source).toBe("Direct");
    expect(classifySource({ referrer: "https://www.ttbooking.in/fleet" }, "ttbooking.in").source).toBe("Direct");
    expect(classifySource({ referrer: "javascript:alert(1)" }).source).toBe("Direct");
  });
});

describe("device, bots and town", () => {
  it("tells phones, tablets and computers apart", () => {
    expect(deviceOf(IPHONE)).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)")).toBe("tablet");
    expect(deviceOf(CHROME_PC)).toBe("computer");
  });

  it("leaves out search engines and link previews", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(IPHONE)).toBe(false);
  });

  it("reads the town and state the host found", () => {
    const h = new Headers({ "x-vercel-ip-city": "Bengaluru", "x-vercel-ip-country": "IN", "x-vercel-ip-country-region": "KA" });
    expect(placeFromHeaders(h)).toEqual({ city: "Bengaluru", region: "Karnataka", country: "IN" });
    expect(placeLabel(placeFromHeaders(h))).toBe("Bengaluru, Karnataka");
    expect(placeFromHeaders(new Headers({ "x-vercel-ip-country-region": "UK", "x-vercel-ip-country": "IN" })).region).toBe("Uttarakhand");
    const abroad = placeFromHeaders(new Headers({ "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country": "BR", "x-vercel-ip-country-region": "SP" }));
    expect(placeLabel(abroad)).toBe("São Paulo, BR");
    expect(placeLabel(placeFromHeaders(new Headers()))).toBeNull();
  });
});

describe("one count per visitor", () => {
  it("keeps the whole IPv4 address and the network half of an IPv6 one", () => {
    expect(ipKey("203.0.113.7")).toBe("203.0.113.7");
    expect(ipKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(ipKey("2401:4900:1c2a:5d10:1111:2222:3333:4444")).toBe("2401:4900:1c2a:5d10::/64");
    expect(ipKey("2401:4900:1c2a:5d10::9")).toBe("2401:4900:1c2a:5d10::/64");
    expect(ipKey("2401:4900::1")).toBe("2401:4900:0:0::/64");
    expect(ipKey(null)).toBe("unknown");
  });

  it("gives the same visitor the same value and never the address itself", () => {
    const a = visitorHash("203.0.113.7", "key-one");
    expect(a).toBe(visitorHash("203.0.113.7", "key-one"));
    expect(a).not.toBe(visitorHash("203.0.113.8", "key-one"));
    expect(a).not.toBe(visitorHash("203.0.113.7", "key-two"));
    expect(visitorHash("2401:4900:1c2a:5d10:1:2:3:4", "k")).toBe(visitorHash("2401:4900:1c2a:5d10:9:8:7:6", "k"));
    expect(a).not.toContain("203");
    expect(visitorHash("203.0.113.7", "")).toHaveLength(32);
  });
});

describe("POST /api/track/contact", () => {
  const body = { kind: "call", page: "/vehicles/12-seater-tempo-traveller", landing: "/", ref: "https://www.google.com/" };

  it("saves one row per visitor and button with where they came from, and no IP address", async () => {
    const res = await press(body);
    expect(res.status).toBe(204);
    expect(upsert).toHaveBeenCalledTimes(1);
    const [row, opts] = upsert.mock.calls[0]!;
    expect(row).toMatchObject({
      kind: "call", page: "/vehicles/12-seater-tempo-traveller", landing_page: "/", source: "Google search", referrer_host: "google.com",
      city: "Bengaluru", region: "Karnataka", country: "IN", device: "phone", campaign: null,
    });
    expect(JSON.stringify(row)).not.toContain("203.0.113.7");
    expect(opts).toEqual({ onConflict: "kind,visitor_hash", ignoreDuplicates: true });

    await press({ ...body, kind: "whatsapp" });
    await press(body, { "x-forwarded-for": "198.51.100.4" });
    const hashes = upsert.mock.calls.map(([r]) => r.visitor_hash);
    expect(hashes[0]).toBe(hashes[1]);
    expect(hashes[2]).not.toBe(hashes[0]);
  });

  it("ignores presses from other sites, bots and staff signed in to the admin", async () => {
    await press(body, { "sec-fetch-site": "cross-site" });
    await press(body, { origin: "https://evil.example" });
    await press(body, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" });
    const now = Math.floor(Date.now() / 1000);
    const staff = signSession({ email: "owner@example.com", mfa: true, iat: now, exp: now + 3600 }, "s".repeat(40));
    await press(body, { cookie: `tib_admin_s=${encodeURIComponent(staff)}` });
    expect(upsert).not.toHaveBeenCalled();
    // An expired or forged admin cookie doesn't hide a real visitor.
    await press(body, { cookie: "tib_admin_s=forged" });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("refuses a body it doesn't understand", async () => {
    expect((await press("not json")).status).toBe(400);
    expect((await press({ ...body, kind: "email" })).status).toBe(400);
    expect((await press({ ...body, page: "https://evil.example" })).status).toBe(400);
    expect((await press({ ...body, extra: 1 })).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("email is optional on the website", () => {
  const enquiry = {
    idempotencyKey: crypto.randomUUID(), fullName: "Asha Rao", phone: "9876543210",
    journey: { tripType: "round_trip", pickup: { label: "Koramangala, Bengaluru" }, destination: { label: "Mysuru, Karnataka" }, pickupAt: "2027-01-10T09:00", returnAt: "2027-01-11T20:00" },
  };
  it("accepts no email, an empty one, and a real one, and refuses a broken one", () => {
    expect(enquirySchema.safeParse(enquiry).success).toBe(true);
    expect(enquirySchema.safeParse({ ...enquiry, email: "" }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...enquiry, email: " Asha@Example.com " }).data?.email).toBe("asha@example.com");
    expect(enquirySchema.safeParse({ ...enquiry, email: "asha@" }).success).toBe(false);
    const booking = { idempotencyKey: crypto.randomUUID(), modelSlug: "x", consent: true };
    expect(bookingRequestSchema.safeParse(booking).success).toBe(true);
    expect(bookingRequestSchema.safeParse({ ...booking, contactEmail: "" }).success).toBe(true);
    expect(bookingRequestSchema.safeParse({ ...booking, contactEmail: "nope" }).success).toBe(false);
  });
});
