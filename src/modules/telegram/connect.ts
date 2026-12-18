import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { serviceClient } from "@/lib/supabase/admin";
import { getSettings } from "@/modules/content/queries";
import { botApi, type TgCall } from "./bot";
import { LINK_HOURS, chatName, expiredText, startCode, welcomeText, type TgUpdate } from "./format";

/*
 * Connecting a person: Admin → Telegram alerts shows a t.me link to the bot with a signed code. Opening it and pressing Start
 * sends "/start <code>" to the bot. The admin then reads the bot's messages (getUpdates: no public web address needed)
 * and saves the chat of everyone whose code is valid. The code carries no data, only a random part, its expiry and a
 * signature made with the bot token, so nothing has to be stored before the link is used.
 */

const sign = (token: string, data: string) => createHmac("sha256", `telegram-connect:${token}`).update(data).digest("base64url").slice(0, 16);

/** 8 random characters, the expiry in base 36 (7) and a 16-character signature: 31 characters Telegram accepts. */
export function makeConnectCode(token: string, now = Date.now()) {
  const nonce = randomBytes(6).toString("base64url");
  const exp = Math.floor(now / 1000 + LINK_HOURS * 3600).toString(36).padStart(7, "0");
  return nonce + exp + sign(token, nonce + exp);
}

export type CodeCheck = { ok: true; nonce: string } | { ok: false; reason: "invalid" | "expired" };

export function readConnectCode(token: string, code: string, now = Date.now()): CodeCheck {
  if (!/^[A-Za-z0-9_-]{31}$/.test(code)) return { ok: false, reason: "invalid" };
  const nonce = code.slice(0, 8);
  const exp = code.slice(8, 15);
  const got = Buffer.from(code.slice(15));
  const want = Buffer.from(sign(token, nonce + exp));
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: "invalid" };
  return parseInt(exp, 36) * 1000 < now ? { ok: false, reason: "expired" } : { ok: true, nonce };
}

export type StartPlan =
  | { kind: "connect"; chatId: number; name: string; username: string | null; nonce: string }
  | { kind: "expired"; chatId: number };

/** What to do with the bot's new messages: connect people who pressed Start from a valid link, in their own chat. */
export function planStarts(updates: TgUpdate[], token: string, now = Date.now()): StartPlan[] {
  const plans: StartPlan[] = [];
  for (const u of updates) {
    const m = u.message;
    if (!m || m.chat.type !== "private") continue;
    const code = startCode(m.text);
    if (!code) continue;
    const check = readConnectCode(token, code, now);
    if (check.ok) plans.push({ kind: "connect", chatId: m.chat.id, name: chatName(m.chat), username: m.chat.username ?? null, nonce: check.nonce });
    else if (check.reason === "expired") plans.push({ kind: "expired", chatId: m.chat.id });
  }
  return plans;
}

export type Collected = { ok: true; connected: number } | { ok: false; status: number; error: string };

/**
 * Read what the bot received and connect everyone who pressed Start from a valid link. Runs when Admin → Telegram alerts
 * opens and every few seconds while it waits for someone. Telegram keeps messages for a day; asking again with
 * `offset` tells it the earlier ones are done. A chat that can't be saved stops the round before that `offset`, so
 * the Start is read again next time.
 */
export async function collectTelegramConnections(token: string, call: TgCall = botApi(token, 4000)): Promise<Collected> {
  const db = serviceClient();
  let offset: number | undefined;
  let connected = 0;
  let siteName: string | null = null;
  const site = async () => (siteName ??= (await getSettings()).site.name);

  for (let round = 0; round < 3; round++) {
    const r = await call<TgUpdate[]>("getUpdates", { offset, limit: 100, timeout: 0, allowed_updates: ["message"] });
    if (!r.ok) return round === 0 ? r : { ok: true, connected };
    if (!r.result.length) return { ok: true, connected };
    for (const p of planStarts(r.result, token)) {
      if (p.kind === "expired") {
        await call("sendMessage", { chat_id: p.chatId, text: expiredText() });
        continue;
      }
      const { data: had } = await db.from("telegram_chats").select("connect_nonce").eq("chat_id", p.chatId).maybeSingle();
      if (had?.connect_nonce === p.nonce) continue; // another open admin page saved it a moment ago
      const { error } = await db.from("telegram_chats")
        .upsert({ chat_id: p.chatId, name: p.name, username: p.username, connect_nonce: p.nonce, last_error: null }, { onConflict: "chat_id" });
      if (error) {
        console.error("telegram connect: could not save the chat", error.message);
        return { ok: false, status: 500, error: "The connection could not be saved. Try again in a minute." };
      }
      connected++;
      await call("sendMessage", { chat_id: p.chatId, text: welcomeText(await site()), parse_mode: "HTML" });
    }
    offset = Math.max(...r.result.map((u) => u.update_id)) + 1;
  }
  // Three full rounds: mark the last one as done too.
  await call("getUpdates", { offset, limit: 1, timeout: 0, allowed_updates: ["message"] });
  return { ok: true, connected };
}
