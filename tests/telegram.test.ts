import { describe, expect, it, vi } from "vitest";
import type { Journey } from "@/modules/bookings/schemas";

vi.mock("@/lib/supabase/admin", () => ({ serviceClient: () => ({}) }));
vi.mock("@/modules/content/queries", () => ({ getSettings: async () => ({ site: { name: "TTBooking.in" } }) }));

const { bookingAlert, chatName, enquiryAlert, isPublicUrl, plainConnectError, plainTelegramError, staffBookingAlert, startCode, telegramPhone, tgEscape, welcomeText } =
  await import("@/modules/telegram/format");
const { makeConnectCode, planStarts, readConnectCode } = await import("@/modules/telegram/connect");
const { deliverAlert, messageBody } = await import("@/modules/telegram/alerts");
const { botIdOf, cleanToken } = await import("@/modules/telegram/bot");
const { openSecret, sealSecret } = await import("@/lib/security/secret-box");
type TgCall = import("@/modules/telegram/bot").TgCall;

// Shaped like a BotFather token; not a real one.
const TOKEN = "123456789:AAH4e-XYZabcdefghijklmnopqrstuvwxyz12";
const journey = {
  tripType: "round_trip", pickup: { label: "Koramangala, Bengaluru" }, destination: { label: "Theni, Tamil Nadu" },
  pickupAt: "2026-12-20T06:00", returnAt: "2026-12-22T21:00",
} as Journey;

describe("telegram alert text", () => {
  it("escapes what Telegram's HTML mode reads as markup", () => {
    expect(tgEscape('<b>"A & B"</b>')).toBe("&lt;b&gt;&quot;A &amp; B&quot;&lt;/b&gt;");
  });

  it("writes Indian mobiles the way Telegram offers to call them", () => {
    for (const p of ["9876543210", "+919876543210", "919876543210", "09876543210"]) expect(telegramPhone(p)).toBe("+91 98765 43210");
    expect(telegramPhone("12345")).toBe("12345");
  });

  it("puts the guest, the trip and two buttons in a new enquiry", () => {
    const a = enquiryAlert({
      siteName: "TTBooking.in", name: "Asha Rao", phone: "98765 43210", email: "asha@example.com", journey,
      category: "Tempo Traveller", capacity: 12, notes: "<script>alert(1)</script> & a roof carrier", adminUrl: "https://ttbooking.in/admin/enquiries/e1",
    });
    expect(a.text.split("\n").slice(0, 4)).toEqual(["📩 <b>New enquiry</b>", "👤 Asha Rao", "📞 +91 98765 43210", "✉️ asha@example.com"]);
    expect(a.text).toContain("🛣️ Outstation Trip\n📍 From: Koramangala, Bengaluru\n🏁 To: Theni, Tamil Nadu\n🕘 Pickup: 20 Dec 2026, 6:00 am\n↩️ Return: 22 Dec 2026, 9:00 pm");
    expect(a.text).toContain("🚐 Vehicle type: Tempo Traveller\n👥 Passengers: 12");
    expect(a.text).toContain("💬 Notes: &lt;script&gt;alert(1)&lt;/script&gt; &amp; a roof carrier");
    expect(a.text).not.toContain("<script>");
    expect(a.buttons.map((b) => b.text)).toEqual(["Open in admin", "WhatsApp Asha"]);
    expect(a.buttons[0]!.url).toBe("https://ttbooking.in/admin/enquiries/e1");
    expect(decodeURIComponent(a.buttons[1]!.url)).toBe("https://wa.me/919876543210?text=Hi Asha, this is TTBooking.in about your trip on 20 Dec 2026.");
  });

  it("leaves out a button Telegram would refuse, so the alert still arrives", () => {
    const a = enquiryAlert({ siteName: "T", name: "Asha", phone: "9876543210", email: "a@b.co", journey, adminUrl: "http://localhost:3001/admin/enquiries/e1" });
    expect(a.buttons.map((b) => b.text)).toEqual(["WhatsApp Asha"]);
    expect(isPublicUrl("https://www.ttbooking.in/admin")).toBe(true);
    for (const u of ["http://localhost:3000/x", "http://127.0.0.1/x", "http://192.168.1.5/x", "https://ttbooking.test/x", "tel:+919876543210", "not a url"]) {
      expect(isPublicUrl(u)).toBe(false);
    }
  });

  it("shows the reference, vehicle and the fare the guest saw in a booking request", () => {
    const base = {
      siteName: "TTBooking.in", reference: "TIB26121800012", name: "Asha Rao", phone: "9876543210", email: "asha@example.com",
      vehicle: "12 Seater Tempo Traveller", journey, adminUrl: "https://ttbooking.in/admin/bookings/b1",
    };
    const priced = bookingAlert({ ...base, fareTotal: 28400, coupon: "WELCOME10" });
    expect(priced.text.split("\n")[0]).toBe("🔔 <b>Booking request</b> <code>TIB26121800012</code>");
    expect(priced.text).toContain("👤 Asha Rao\n📞 +91 98765 43210\n✉️ asha@example.com");
    expect(priced.text).toContain("🚐 Vehicle: 12 Seater Tempo Traveller\n🛣️ Outstation Trip");
    expect(priced.text).toContain("💰 Fare shown to the guest: <b>₹28,400</b>\n🏷️ Coupon: WELCOME10");
    expect(priced.buttons.map((b) => b.text)).toEqual(["Open booking", "WhatsApp Asha"]);
    expect(decodeURIComponent(priced.buttons[1]!.url)).toContain("about your booking request TIB26121800012.");
    const quote = bookingAlert({ ...base, fareTotal: null });
    expect(quote.text).toContain("💰 Fare: not shown, the guest needs a quote");
    expect(quote.text).not.toContain("Coupon");
  });

  it("tells who added a booking in the admin and how the customer reached us", () => {
    const base = {
      siteName: "TTBooking.in", reference: "TIB26121800026", name: "Ravi Kumar", phone: "9876543210", email: "", vehicle: "Tempo Traveller 12 Seater",
      journey, total: 18500, source: "phone", addedBy: "Owner", test: false, adminUrl: "https://ttbooking.in/admin/bookings/b9",
    };
    const a = staffBookingAlert(base);
    expect(a.text.split("\n").slice(0, 3)).toEqual(["📝 <b>New booking</b> <code>TIB26121800026</code>", "👤 Ravi Kumar", "📞 +91 98765 43210"]);
    expect(a.text).toContain("🚐 Vehicle: Tempo Traveller 12 Seater\n🛣️ Outstation Trip");
    expect(a.text).toContain("💰 Price agreed: <b>₹18,500</b>\n🧑‍💼 Added by Owner in the admin\n☎️ How they reached us: Phone call");
    expect(a.buttons.map((b) => b.text)).toEqual(["Open booking", "WhatsApp Ravi"]);

    const t = staffBookingAlert({ ...base, total: null, test: true, vehicle: null, journey: { ...journey, pickupAt: "" } as Journey });
    expect(t.text.split("\n")[0]).toBe("🧪 <b>Test booking</b> <code>TIB26121800026</code>");
    expect(t.text).toContain("💰 Price: not agreed yet");
    expect(t.text).not.toContain("Pickup:");
  });

  it("explains Telegram's refusals in words", () => {
    expect(plainTelegramError({ status: 403, error: "Forbidden: bot was blocked by the user" })).toMatch(/blocked the bot/);
    expect(plainTelegramError({ status: 400, error: "Bad Request: chat not found" })).toMatch(/can't find this chat/);
    expect(plainConnectError({ status: 409, error: "Conflict: can't use getUpdates method while webhook is active" })).toMatch(/webhook/);
    expect(plainConnectError({ status: 401, error: "Unauthorized" })).toMatch(/BotFather/);
    expect(plainConnectError({ status: 500, error: "The connection could not be saved. Try again in a minute." })).toBe("The connection could not be saved. Try again in a minute.");
    expect(welcomeText("A & B")).toContain("Connected to A &amp; B");
  });

  it("takes a pasted token only when it has BotFather's shape", () => {
    expect(cleanToken(` ${TOKEN} \n`)).toBe(TOKEN);
    expect(cleanToken("")).toBeNull();
    expect(cleanToken("my-bot-token")).toBeNull();
    expect(cleanToken(`${TOKEN} extra`)).toBeNull();
    expect(botIdOf(TOKEN)).toBe("123456789");
  });

  it("keeps the token encrypted, readable only with the same server key", () => {
    const key = "service-role-key-for-tests";
    const sealed = sealSecret(TOKEN, key);
    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(sealed).not.toContain(TOKEN);
    expect(sealSecret(TOKEN, key)).not.toBe(sealed);
    expect(openSecret(sealed, key)).toBe(TOKEN);
    expect(openSecret(sealed, "another-key")).toBeNull();
    const parts = sealed.split(".");
    parts[2] = parts[2]!.slice(0, -2) + (parts[2]!.endsWith("AA") ? "BB" : "AA");
    expect(openSecret(parts.join("."), key)).toBeNull();
    expect(openSecret("not sealed", key)).toBeNull();
  });
});

describe("telegram connect links", () => {
  const now = Date.parse("2026-12-18T10:00:00Z");

  it("makes a signed code Telegram accepts, valid for two hours", () => {
    const code = makeConnectCode(TOKEN, now);
    expect(code).toMatch(/^[A-Za-z0-9_-]{31}$/);
    expect(readConnectCode(TOKEN, code, now + 60_000)).toEqual({ ok: true, nonce: code.slice(0, 8) });
    expect(readConnectCode(TOKEN, code, now + 2 * 3_600_000 + 60_000)).toEqual({ ok: false, reason: "expired" });
    expect(makeConnectCode(TOKEN, now)).not.toBe(code);
  });

  it("refuses a changed code or one made for another bot", () => {
    const code = makeConnectCode(TOKEN, now);
    const changed = code.slice(0, 30) + (code.endsWith("A") ? "B" : "A");
    expect(readConnectCode(TOKEN, changed, now)).toEqual({ ok: false, reason: "invalid" });
    expect(readConnectCode("987654321:BBH4e-XYZabcdefghijklmnopqrstuvwxyz12", code, now)).toEqual({ ok: false, reason: "invalid" });
    expect(readConnectCode(TOKEN, "short", now)).toEqual({ ok: false, reason: "invalid" });
  });

  it("finds the code after /start", () => {
    expect(startCode("/start abc_DEF-123")).toBe("abc_DEF-123");
    expect(startCode("/start@TTBookingAlertsBot abc")).toBe("abc");
    expect(startCode("/start")).toBeNull();
    expect(startCode("hello")).toBeNull();
    expect(startCode(undefined)).toBeNull();
  });

  it("connects people who pressed Start in their own chat from a valid link", () => {
    const good = makeConnectCode(TOKEN, now);
    const old = makeConnectCode(TOKEN, now - 3 * 3_600_000);
    const person = (id: number, extra: object = {}) => ({ id, type: "private", first_name: "Asha", last_name: "Rao", ...extra });
    const plans = planStarts([
      { update_id: 1, message: { chat: person(11, { username: "asharao" }), text: `/start ${good}` } },
      { update_id: 2, message: { chat: { id: -55, type: "group", title: "Staff" }, text: `/start@Bot ${good}` } },
      { update_id: 3, message: { chat: person(12), text: `/start ${old}` } },
      { update_id: 4, message: { chat: person(13), text: "hello" } },
      { update_id: 5, message: { chat: person(14), text: "/start not-a-real-code-at-all-123456" } },
      { update_id: 6 },
    ], TOKEN, now);
    expect(plans).toEqual([
      { kind: "connect", chatId: 11, name: "Asha Rao", username: "asharao", nonce: good.slice(0, 8) },
      { kind: "expired", chatId: 12 },
    ]);
    expect(chatName({ id: 5, type: "private", username: "ops" })).toBe("@ops");
    expect(chatName({ id: 5, type: "private" })).toBe("Chat 5");
  });
});

describe("telegram delivery", () => {
  const alert = { text: "<b>New enquiry</b>", buttons: [{ text: "Open in admin", url: "https://ttbooking.in/admin" }, { text: "WhatsApp Asha", url: "https://wa.me/919876543210" }] };
  const answers = (...list: Awaited<ReturnType<TgCall>>[]) => {
    const bodies: Record<string, unknown>[] = [];
    const call = (async (_method: string, body: Record<string, unknown>) => { bodies.push(body); return list.shift() ?? { ok: true, result: {} }; }) as TgCall;
    return { call, bodies };
  };
  const noWait = vi.fn(async () => {});

  it("sends HTML with no link preview and the buttons in one row", () => {
    expect(messageBody(7, alert)).toEqual({
      chat_id: 7, text: "<b>New enquiry</b>", parse_mode: "HTML", link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: [[{ text: "Open in admin", url: "https://ttbooking.in/admin" }, { text: "WhatsApp Asha", url: "https://wa.me/919876543210" }]] },
    });
    expect(messageBody(7, alert, false)).not.toHaveProperty("reply_markup");
  });

  it("waits and tries again when Telegram asks to slow down", async () => {
    const { call, bodies } = answers({ ok: false, status: 429, error: "Too Many Requests: retry after 2", retryAfter: 2 });
    expect(await deliverAlert(call, 7, alert, noWait)).toEqual({ ok: true });
    expect(bodies).toHaveLength(2);
    expect(noWait).toHaveBeenCalledWith(2000);
  });

  it("sends the alert without buttons when Telegram refuses a button", async () => {
    const { call, bodies } = answers({ ok: false, status: 400, error: "Bad Request: BUTTON_URL_INVALID" });
    expect(await deliverAlert(call, 7, alert, noWait)).toEqual({ ok: true });
    expect(bodies[0]).toHaveProperty("reply_markup");
    expect(bodies[1]).not.toHaveProperty("reply_markup");
  });

  it("tries once more after a dropped connection, and stops at once when the person blocked the bot", async () => {
    const dropped = answers({ ok: false, status: 0, error: "fetch failed" });
    expect(await deliverAlert(dropped.call, 7, alert, noWait)).toEqual({ ok: true });
    expect(dropped.bodies).toHaveLength(2);
    const blocked = answers({ ok: false, status: 403, error: "Forbidden: bot was blocked by the user" });
    expect(await deliverAlert(blocked.call, 7, alert, noWait)).toMatchObject({ ok: false, status: 403 });
    expect(blocked.bodies).toHaveLength(1);
  });
});
