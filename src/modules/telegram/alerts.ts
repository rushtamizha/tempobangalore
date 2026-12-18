import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { absoluteUrl } from "@/lib/utils";
import type { Journey } from "@/modules/bookings/schemas";
import { getSettings } from "@/modules/content/queries";
import { botApi, botToken, type TgCall, type TgFail } from "./bot";
import { plainTelegramError, staffBookingAlert, type TelegramAlert } from "./format";

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The sendMessage request for one chat. Links in the text get no preview card; buttons sit in one row. */
export function messageBody(chatId: number, alert: TelegramAlert, withButtons = true) {
  return {
    chat_id: chatId,
    text: alert.text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(withButtons && alert.buttons.length ? { reply_markup: { inline_keyboard: [alert.buttons.map((b) => ({ text: b.text, url: b.url }))] } } : {}),
  };
}

/**
 * Send one alert to one chat. When Telegram asks to slow down (up to 5 seconds) it waits and tries again; when it
 * refuses a button link it sends the alert without buttons; a failed connection gets one more try after a second.
 */
export async function deliverAlert(call: TgCall, chatId: number, alert: TelegramAlert, wait = pause): Promise<{ ok: true } | TgFail> {
  let withButtons = true;
  let last: TgFail = { ok: false, status: 0, error: "Not sent" };
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await call("sendMessage", messageBody(chatId, alert, withButtons));
    if (r.ok) return { ok: true };
    last = r;
    if (r.status === 429 && (r.retryAfter ?? 1) <= 5) await wait((r.retryAfter ?? 1) * 1000);
    else if (r.status === 400 && withButtons && /button|url/i.test(r.error)) withButtons = false;
    else if (r.status === 0 && attempt === 0) await wait(1000);
    else return r;
  }
  return last;
}

/**
 * Send an alert to every connected chat and note on each the time it arrived or Telegram's reason, for
 * Admin → Telegram alerts. Runs after the guest's page has answered (next/server `after`), so it never slows or breaks a booking.
 */
export async function sendTelegramAlert(alert: TelegramAlert) {
  try {
    const token = await botToken();
    if (!token) return;
    const db = serviceClient();
    const { data, error } = await db.from("telegram_chats").select("id, chat_id");
    if (error) {
      console.error("telegram alert: connected chats unavailable", error.message);
      return;
    }
    const call = botApi(token);
    await Promise.all((data ?? []).map(async (c: { id: string; chat_id: number | string }) => {
      const r = await deliverAlert(call, Number(c.chat_id), alert);
      const { error: noteError } = await db.from("telegram_chats")
        .update(r.ok ? { last_sent_at: new Date().toISOString(), last_error: null } : { last_error: plainTelegramError(r) })
        .eq("id", c.id);
      if (!r.ok) console.error("telegram alert not delivered", r.status, r.error);
      if (noteError) console.error("telegram alert: could not note the result", noteError.message);
    }));
  } catch (e) {
    console.error("telegram alert failed", e instanceof Error ? e.message : e);
  }
}

/** New booking in the admin: read what was saved and tell everyone connected. Never throws. */
export async function alertStaffBooking(bookingId: string, addedBy: string) {
  try {
    const db = serviceClient();
    const { data: b, error } = await db.from("bookings")
      .select("reference, guest_name, guest_phone, contact_email, journey, customer_total, source, is_test, model_id")
      .eq("id", bookingId).maybeSingle();
    if (error || !b) {
      console.error("telegram alert: booking unavailable", error?.message ?? bookingId);
      return;
    }
    const [{ site }, { data: model }] = await Promise.all([
      getSettings(),
      db.from("vehicle_models").select("name").eq("id", b.model_id).maybeSingle(),
    ]);
    await sendTelegramAlert(staffBookingAlert({
      siteName: site.name, reference: b.reference, name: b.guest_name, phone: b.guest_phone, email: b.contact_email ?? "",
      vehicle: (model as { name?: string } | null)?.name ?? null, journey: b.journey as Journey,
      total: b.customer_total == null ? null : Number(b.customer_total), source: b.source ?? "", addedBy, test: !!b.is_test,
      adminUrl: absoluteUrl(`/admin/bookings/${bookingId}`),
    }));
  } catch (e) {
    console.error("telegram alert: staff booking", e instanceof Error ? e.message : e);
  }
}
