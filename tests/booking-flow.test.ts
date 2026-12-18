import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashToken } from "@/lib/security/tokens";
import { isoToISTLocal } from "@/lib/utils";
import { demoBookingSettings, demoCategories, demoModels, demoSettings } from "@/modules/content/demo";
import type { PricingData } from "@/modules/fares/engine";
import { after } from "next/server";
import { sendTelegramAlert } from "@/modules/telegram/alerts";

// ---------------------------------------------------------------- mocks
const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (cookieJar.has(k) ? { value: cookieJar.get(k) } : undefined), set: (k: string, v: string) => cookieJar.set(k, v) }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "vitest" }),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn, revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { ADMIN_NOTIFY_EMAIL: "ops@ttbooking.in" }, isSupabaseConfigured: true }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/modules/email/outbox", () => ({ processOutbox: vi.fn() }));
vi.mock("@/modules/telegram/alerts", () => ({ sendTelegramAlert: vi.fn() }));
vi.mock("@/modules/fares/distance", () => ({ roadRoute: async () => null }));

const model = demoModels.find((m) => m.slug === "17-seater-tempo-traveller")!;
const pricing: PricingData = {
  fareRules: [{ id: "fr", model_id: model.id, trip_type: "round_trip", per_km: 25, min_km_per_day: 250, driver_allowance_per_day: 400, night_allowance: 0, extra_km_rate: 25, extra_hour_rate: 250, tax_percent: 5, effective_from: "2020-01-01", effective_to: null, is_active: true }],
  routeFares: [{ id: "rf", model_id: model.id, origin: "Bangalore", destination: "Mysore", destination_aliases: ["mysuru"], distance_km: 145, duration_text: null, distance_verified: true, permit_charge: 0, effective_from: "2020-01-01", effective_to: null, is_active: true }],
  localPackages: [], airportFares: [], permits: [], discounts: [],
};
vi.mock("@/modules/content/queries", () => ({
  getFleet: async () => ({ categories: demoCategories, models: demoModels }),
  getSettings: async () => ({ site: demoSettings, booking: demoBookingSettings }),
  getPricing: async () => pricing,
  TAGS: { pricing: "pricing" },
}));

const day = (d: number, h: number) => `${isoToISTLocal(new Date(Date.now() + d * 86_400_000).toISOString()).slice(0, 10)}T${String(h).padStart(2, "0")}:00`;
const journey = { tripType: "round_trip", pickup: { label: "Koramangala, Bengaluru" }, destination: { label: "Mysuru, Karnataka" }, pickupAt: day(10, 6), returnAt: day(11, 20) };

const rpc = vi.fn();
let enquiryRow: Record<string, unknown> | null = null;
vi.mock("@/lib/supabase/admin", () => ({
  serviceClient: () => ({
    rpc,
    from: (table: string) => {
      const q = {
        select: () => q, eq: (col: string, val: string) => { (q as { _eq?: [string, string] })._eq = [col, val]; return q; }, gt: () => q,
        maybeSingle: async () => {
          if (table === "enquiries") {
            const [, v] = (q as { _eq?: [string, string] })._eq ?? [];
            return { data: enquiryRow && v === enquiryRow.access_token_hash ? enquiryRow : null };
          }
          return { data: null };
        },
        update: () => ({ eq: async () => ({ error: null }) }),
        upsert: async () => ({ error: null }),
      };
      return q;
    },
  }),
}));

const actions = await import("@/modules/bookings/actions");

/** Run what the actions left for after the response (emails, Telegram) and return the Telegram alerts sent. */
async function telegramSent() {
  for (const [task] of vi.mocked(after).mock.calls) await (task as () => unknown)();
  return vi.mocked(sendTelegramAlert).mock.calls.map(([a]) => a);
}

beforeEach(() => {
  rpc.mockReset();
  vi.mocked(after).mockClear();
  vi.mocked(sendTelegramAlert).mockClear();
  cookieJar.clear();
  enquiryRow = null;
});

describe("enquiry step", () => {
  it("validates, saves via create_enquiry with a single admin email, and sets an HttpOnly session token", async () => {
    rpc.mockResolvedValue({ data: [{ enquiry_id: "e1", created: true }], error: null });
    const r = await actions.submitEnquiry({
      idempotencyKey: crypto.randomUUID(), journey, categorySlug: "tempo-traveller", capacity: 17,
      fullName: "Asha Rao", phone: "98765 43210", email: "asha@example.com", pickupAddress: "12 MG Road, Bengaluru", notes: "", website: "", startedAt: Date.now() - 10_000,
    });
    expect(r).toMatchObject({ ok: true, redirectTo: "/book/results?class=tempo-traveller&seats=17" });
    const [fn, args] = rpc.mock.calls[0]!;
    expect(fn).toBe("create_enquiry");
    expect(args.p.phone).toBe("+919876543210");
    expect(args.p_admin_email).toBe("ops@ttbooking.in");
    const token = cookieJar.get("tib_enq")!;
    expect(token).toBeTruthy();
    expect(args.p.access_token_hash).toBe(hashToken(token));
    expect(JSON.stringify(args)).not.toContain(token); // raw token never stored
  });

  it("takes a name and mobile without an email, and still checks an email that is typed", async () => {
    rpc.mockResolvedValue({ data: [{ enquiry_id: "e3", created: true }], error: null });
    const base = { categorySlug: "tempo-traveller", fullName: "Asha Rao", phone: "9876543210", journey, website: "", startedAt: Date.now() - 10_000 };
    expect(await actions.submitEnquiry({ ...base, idempotencyKey: crypto.randomUUID() })).toMatchObject({ ok: true });
    expect(await actions.submitEnquiry({ ...base, idempotencyKey: crypto.randomUUID(), email: "  " })).toMatchObject({ ok: true });
    expect(rpc.mock.calls.map((c) => c[1].p.email)).toEqual(["", ""]);
    expect(rpc.mock.calls[0]![1].p_email_html).not.toContain(">Email<");
    const bad = await actions.submitEnquiry({ ...base, idempotencyKey: crypto.randomUUID(), email: "asha@" });
    expect(bad).toMatchObject({ ok: false, fieldErrors: { email: "Enter a valid email" } });
  });

  it("takes the pickup address from the place picked in the search", async () => {
    rpc.mockResolvedValue({ data: [{ enquiry_id: "e2", created: true }], error: null });
    const base = { categorySlug: "tempo-traveller", fullName: "Asha Rao", phone: "9876543210", email: "asha@example.com", website: "", startedAt: Date.now() - 10_000 };
    expect(await actions.submitEnquiry({ ...base, idempotencyKey: crypto.randomUUID(), journey })).toMatchObject({ ok: true });
    expect(rpc.mock.calls[0]![1].p.pickup_address).toBe("Koramangala, Bengaluru");
    const airport = { tripType: "airport", direction: "pickup", airportCode: "BLR", terminal: "Terminal 1", location: { label: "Whitefield, Bengaluru" }, pickupAt: day(10, 9) };
    expect(await actions.submitEnquiry({ ...base, idempotencyKey: crypto.randomUUID(), journey: airport })).toMatchObject({ ok: true });
    expect(rpc.mock.calls[1]![1].p.pickup_address).toBe("Whitefield, Bengaluru");
  });

  it("sends one Telegram alert for a new enquiry and none for a repeated click", async () => {
    const raw = { idempotencyKey: crypto.randomUUID(), journey, fullName: "Asha Rao", phone: "9876543210", email: "asha@example.com", website: "", startedAt: Date.now() - 10_000 };
    rpc.mockResolvedValue({ data: [{ enquiry_id: "e1", created: true }], error: null });
    await actions.submitEnquiry(raw);
    const [alert, ...more] = await telegramSent();
    expect(more).toEqual([]);
    expect(alert!.text).toContain("📩 <b>New enquiry</b>\n👤 Asha Rao");
    expect(alert!.buttons[0]!.url).toMatch(/\/admin\/enquiries\/e1$/);

    vi.mocked(after).mockClear();
    vi.mocked(sendTelegramAlert).mockClear();
    rpc.mockResolvedValue({ data: [{ enquiry_id: "e1", created: false }], error: null });
    expect(await actions.submitEnquiry(raw)).toMatchObject({ ok: true });
    expect(await telegramSent()).toEqual([]);
  });

  it("rejects bots via honeypot", async () => {
    const r = await actions.submitEnquiry({ idempotencyKey: crypto.randomUUID(), journey, fullName: "Bot", phone: "9876543210", email: "b@b.co", pickupAddress: "somewhere 1", website: "spam" });
    expect(r.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("booking submission", () => {
  const withSession = () => {
    cookieJar.set("tib_enq", "tok");
    enquiryRow = { id: "e1", lead_id: "l1", access_token_hash: hashToken("tok"), journey, category_id: null, capacity: 17, pickup_address: "12 MG Road", notes: null, lead: { full_name: "Asha Rao", phone: "+919876543210", email: "asha@example.com" } };
  };
  const input = () => ({ idempotencyKey: crypto.randomUUID(), modelSlug: model.slug, contactEmail: "asha@example.com", couponCode: "", passengers: [{ fullName: "Ravi", age: "34" }], consent: true, website: "", startedAt: Date.now() - 10_000 });

  it("requires the guest's own session (no IDOR via ids)", async () => {
    const r = await actions.submitBooking(input());
    expect(r).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignores browser prices and persists a server-calculated fare snapshot", async () => {
    withSession();
    expect((await actions.submitBooking({ ...input(), fare_total: 1 })).ok).toBe(false); // strict schema
    rpc.mockResolvedValue({ data: [{ booking_id: "b1", reference: "TIB26110301001", created: true }], error: null });
    const r = await actions.submitBooking(input());
    expect(r.ok).toBe(true);
    expect((r as { redirectTo: string }).redirectTo).toMatch(/^\/booking\/TIB26110301001\?t=[\w-]+&new=1$/);
    const p = rpc.mock.calls[0]![1].p;
    // 2 days × 250 km min (500) > 290 actual → 500 × 25 = 12500 + 5% = 13125. Driver bata is paid on the trip.
    expect(p.fare_total).toBe(13125);
    expect(p.fare_snapshot.fare.kind).toBe("priced");
    expect(p.lead_id).toBe("l1");
    expect(p.passengers).toEqual([{ full_name: "Ravi", age: 34 }]);
    expect(p.emails.map((e: { to: string }) => e.to)).toEqual(["asha@example.com", "ops@ttbooking.in"]);
    expect(p.view_token_hash).toHaveLength(64);
  });

  it("books without an email: nothing is queued for the guest, the owner still gets theirs", async () => {
    withSession();
    rpc.mockResolvedValue({ data: [{ booking_id: "b3", reference: "TIB26110301003", created: true }], error: null });
    const r = await actions.submitBooking({ ...input(), contactEmail: "" });
    expect(r).toMatchObject({ ok: true });
    const p = rpc.mock.calls[0]![1].p;
    expect(p.contact_email).toBe("");
    expect(p.emails.map((e: { to: string }) => e.to)).toEqual(["ops@ttbooking.in"]);
  });

  it("reports duplicate submissions instead of creating a second booking", async () => {
    withSession();
    rpc.mockResolvedValue({ data: [{ booking_id: "b1", reference: "TIB26110301001", created: false }], error: null });
    const r = await actions.submitBooking(input());
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain("TIB26110301001");
  });

  it("rejects hidden or unknown vehicles", async () => {
    withSession();
    const r = await actions.submitBooking({ ...input(), modelSlug: "does-not-exist" });
    expect(r.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("submits enquiry-only vehicles as custom quotes (no invented price)", async () => {
    withSession();
    rpc.mockResolvedValue({ data: [{ booking_id: "b2", reference: "TIB26110301002", created: true }], error: null });
    await actions.submitBooking({ ...input(), modelSlug: "26-seater-tempo-traveller" });
    const p = rpc.mock.calls[0]![1].p;
    expect(p.is_custom_quote).toBe(true);
    expect(p.fare_total).toBeNull();
  });

  it("sends one Telegram alert for a new booking request, with the fare the guest saw", async () => {
    withSession();
    rpc.mockResolvedValue({ data: [{ booking_id: "b1", reference: "TIB26110301001", created: true }], error: null });
    await actions.submitBooking(input());
    const [alert, ...more] = await telegramSent();
    expect(more).toEqual([]);
    expect(alert!.text).toContain("🔔 <b>Booking request</b> <code>TIB26110301001</code>");
    expect(alert!.text).toContain("💰 Fare shown to the guest: <b>₹13,125</b>");
    expect(alert!.buttons[0]!.url).toMatch(/\/admin\/bookings\/b1$/);
  });
});
