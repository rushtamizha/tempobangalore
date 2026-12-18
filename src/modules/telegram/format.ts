/*
 * The Telegram messages the business gets: their text and buttons, and how Telegram's answers read in the admin.
 * Pure (no network, no database), so tests can check them. Messages use Telegram's HTML mode with only <b>, and every
 * value that came from a guest is escaped.
 */
import { formatDate, formatINR, istLocalToISO } from "@/lib/utils";
import { describeJourney } from "@/modules/bookings/describe";
import type { Journey } from "@/modules/bookings/schemas";
import { SOURCE_LABEL, whatsappLink } from "@/modules/crm/shared";

/** How long a connect link from Admin → Telegram alerts works: enough to open it on a phone or send it to someone on the staff. */
export const LINK_HOURS = 2;

export type TelegramButton = { text: string; url: string };
export type TelegramAlert = { text: string; buttons: TelegramButton[] };

/** Telegram's HTML mode needs &, < and > escaped in text, and " inside a link. */
export const tgEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** "+91 98765 43210" for an Indian mobile in any form the site accepts, so a tap on it in Telegram offers to call. */
export function telegramPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const ten = digits.slice(-10);
  return digits.length <= 12 && /^[6-9]\d{9}$/.test(ten) ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : phone;
}

/** Telegram refuses the whole message when a button links to this computer, so only public links become buttons. */
export function isPublicUrl(url: string) {
  try {
    const u = new URL(url);
    const host = u.hostname;
    return (u.protocol === "https:" || u.protocol === "http:") && host.includes(".")
      && !/^(localhost|127\.|0\.0\.0\.0)/.test(host) && !/^\d+\.\d+\.\d+\.\d+$/.test(host) && !/\.(localhost|local|test)$/.test(host);
  } catch {
    return false;
  }
}

const buttons = (list: TelegramButton[]) => list.filter((b) => isPublicUrl(b.url));

/** Blocks of lines with a blank line between blocks; empty entries are left out. */
function blocks(...groups: unknown[][]) {
  return groups
    .map((g) => g.filter((x): x is string => typeof x === "string" && x.length > 0).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

/*
 * Every alert has the same shape, so it can be read at a glance on a phone: an emoji and a bold title that say what
 * happened (the notification shows this line), then the person, the vehicle and trip, and the money. Each line starts
 * with its own emoji. References are code, so a tap copies them.
 */
const TRIP_ICON: Record<string, string> = { round_trip: "🛣️", one_way: "🛣️", local: "🏙️", airport: "✈️" };
const ROW_ICON: Record<string, string> = {
  From: "📍", To: "🏁", Return: "↩️", Package: "⏱️", "Pickup time": "🕘", "Flight arrival": "🛬", Departure: "🛫",
};
const SOURCE_ICON: Record<string, string> = { phone: "☎️", whatsapp: "💬", email: "✉️", walk_in: "🚶", referral: "🤝", website: "🌐" };

/** The trip in the words describeJourney uses, one emoji per line; the trip type leads without a label. */
function tripLines(j: Journey) {
  return describeJourney(j).map(([k, v]) => {
    if (k === "Trip") return `${TRIP_ICON[j.tripType] ?? "🧭"} ${tgEscape(v)}`;
    // "Pickup" is the place on a local trip and the time on the others.
    const icon = k === "Pickup" ? (j.tripType === "local" ? "📍" : "🕘") : ROW_ICON[k] ?? "•";
    return `${icon} ${tgEscape(k)}: ${tgEscape(v)}`;
  });
}

const person = (name: string, phone: string, email: string) =>
  [`👤 ${tgEscape(name)}`, `📞 ${tgEscape(telegramPhone(phone))}`, email && `✉️ ${tgEscape(email)}`];

const refCode = (reference: string) => `<code>${tgEscape(reference)}</code>`;

/** Step 2 of the booking form: the guest left their name, mobile and trip, before choosing a vehicle. */
export function enquiryAlert(d: {
  siteName: string; name: string; phone: string; email: string; journey: Journey;
  category?: string; capacity?: number; notes?: string; adminUrl: string;
}): TelegramAlert {
  const first = firstName(d.name);
  const day = formatDate(istLocalToISO(d.journey.pickupAt));
  return {
    text: blocks(
      ["📩 <b>New enquiry</b>", ...person(d.name, d.phone, d.email)],
      [...tripLines(d.journey), d.category && `🚐 Vehicle type: ${tgEscape(d.category)}`, d.capacity && `👥 Passengers: ${d.capacity}`],
      [d.notes && `💬 Notes: ${tgEscape(clip(d.notes, 400))}`],
    ),
    buttons: buttons([
      { text: "Open in admin", url: d.adminUrl },
      { text: `WhatsApp ${first}`, url: whatsappLink(d.phone, `Hi ${first}, this is ${d.siteName} about your trip on ${day}.`) },
    ]),
  };
}

/** Step 4: the guest chose a vehicle and sent the booking request. `fareTotal` is null when the site showed no price. */
export function bookingAlert(d: {
  siteName: string; reference: string; name: string; phone: string; email: string; vehicle: string; journey: Journey;
  fareTotal: number | null; coupon?: string | null; adminUrl: string;
}): TelegramAlert {
  const first = firstName(d.name);
  return {
    text: blocks(
      [`🔔 <b>Booking request</b> ${refCode(d.reference)}`, ...person(d.name, d.phone, d.email)],
      [`🚐 Vehicle: ${tgEscape(d.vehicle)}`, ...tripLines(d.journey)],
      [
        d.fareTotal != null ? `💰 Fare shown to the guest: <b>${formatINR(d.fareTotal)}</b>` : "💰 Fare: not shown, the guest needs a quote",
        d.coupon && `🏷️ Coupon: ${tgEscape(d.coupon)}`,
      ],
    ),
    buttons: buttons([
      { text: "Open booking", url: d.adminUrl },
      { text: `WhatsApp ${first}`, url: whatsappLink(d.phone, `Hi ${first}, this is ${d.siteName} about your booking request ${d.reference}.`) },
    ]),
  };
}

/**
 * A booking added with New booking in the admin (a phone call, WhatsApp, a walk-in…), so the owner hears about bookings
 * the staff take too. `total` is null until a price is agreed; a test booking says so in its first line.
 */
export function staffBookingAlert(d: {
  siteName: string; reference: string; name: string; phone: string; email: string; vehicle: string | null; journey: Journey;
  total: number | null; source: string; addedBy: string; test: boolean; adminUrl: string;
}): TelegramAlert {
  const first = firstName(d.name);
  let trip: string[] = [];
  try {
    trip = tripLines(d.journey);
  } catch {
    // A trip without a readable date leaves its lines out; the booking in the admin still shows it.
  }
  return {
    text: blocks(
      [`${d.test ? "🧪 <b>Test booking</b>" : "📝 <b>New booking</b>"} ${refCode(d.reference)}`, ...person(d.name, d.phone, d.email)],
      [d.vehicle && `🚐 Vehicle: ${tgEscape(d.vehicle)}`, ...trip],
      [
        d.total != null ? `💰 Price agreed: <b>${formatINR(d.total)}</b>` : "💰 Price: not agreed yet",
        `🧑‍💼 Added by ${tgEscape(d.addedBy)} in the admin`,
        `${SOURCE_ICON[d.source] ?? "📥"} How they reached us: ${tgEscape(SOURCE_LABEL[d.source] ?? d.source)}`,
      ],
    ),
    buttons: buttons([
      { text: "Open booking", url: d.adminUrl },
      { text: `WhatsApp ${first}`, url: whatsappLink(d.phone, `Hi ${first}, this is ${d.siteName} about your booking ${d.reference}.`) },
    ]),
  };
}

/** "Send test" in Admin → Telegram alerts. */
export function testAlert(siteName: string, adminUrl: string): TelegramAlert {
  return {
    text: blocks([`✅ <b>Test message from ${tgEscape(siteName)}</b>`, "New enquiries and bookings show up in this chat."]),
    buttons: buttons([{ text: "Open the admin", url: adminUrl }]),
  };
}

export const welcomeText = (siteName: string) =>
  `👋 <b>Connected to ${tgEscape(siteName)}</b>\nNew enquiries and bookings will show up in this chat.`;

export const expiredText = () =>
  "⌛ This link has expired. A new one is in the admin under Telegram alerts.";

export type TgChat = { id: number; type: string; first_name?: string; last_name?: string; username?: string; title?: string };
export type TgUpdate = { update_id: number; message?: { chat: TgChat; text?: string } };

/** The code after /start, as Telegram sends it when someone opens the bot from a t.me link and presses Start. */
export function startCode(text: string | undefined) {
  return /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{1,64})\s*$/.exec(text ?? "")?.[1] ?? null;
}

/** The person's name as their Telegram shows it. */
export function chatName(chat: TgChat) {
  const name = [chat.first_name, chat.last_name].filter(Boolean).join(" ").trim() || chat.title || (chat.username ? `@${chat.username}` : `Chat ${chat.id}`);
  return clip(name, 120);
}

/** Telegram's reason for a failed message, in words for the Telegram alerts page. */
export function plainTelegramError(r: { status: number; error: string }) {
  if (r.status === 403) return "This person blocked the bot or deleted the chat. They can open the bot and press Start again.";
  if (r.status === 400 && /chat not found/i.test(r.error)) return "Telegram can't find this chat. Remove it and connect again.";
  if (r.status === 401 || r.status === 404) return "Telegram doesn't know the bot token. Copy it again from @BotFather.";
  return `Telegram said: ${r.error}`.slice(0, 300);
}

/** Why the admin couldn't read the bot's messages, in words for the Telegram alerts page. */
export function plainConnectError(r: { status: number; error: string }) {
  if (r.status === 409) return "This bot sends its messages to another program (a webhook), so the admin can't read them. Use a bot made only for this website.";
  if (r.status === 401 || r.status === 404) return "Telegram doesn't know the bot token. Copy it again from @BotFather.";
  if (r.status === 500) return r.error;
  return `Telegram didn't answer: ${r.error}`.slice(0, 300);
}
