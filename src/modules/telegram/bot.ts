import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { openSecret } from "@/lib/security/secret-box";

/*
 * Talking to Telegram's Bot API with the business's own bot. The owner pastes the bot's token in Admin → Telegram
 * alerts; it is stored encrypted in `app_secrets`. Calls never throw and never put the token in an error,
 * since errors reach the admin.
 */

export const BOT_TOKEN_KEY = "telegram_bot_token";

/** BotFather's tokens: the bot's number, a colon, then about 35 letters, digits, - or _. */
const TOKEN_SHAPE = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;

/** The token as pasted, without spaces around it, or null when it doesn't have BotFather's shape. */
export function cleanToken(raw: string) {
  const t = raw.trim();
  return TOKEN_SHAPE.test(t) ? t : null;
}

/** The bot's number, the part before the colon. A new token for the same bot keeps it. */
export const botIdOf = (token: string) => token.split(":")[0] ?? "";

/** Before migration 000019 the tables aren't there; PostgREST names the table in the error. */
export const missingTable = (e: { code?: string; message: string }) =>
  e.code === "PGRST205" || e.code === "42P01" || /app_secrets|telegram_chats/.test(e.message);

export type StoredToken =
  | { state: "none" } | { state: "no-table" } | { state: "unreadable" } | { state: "error" }
  | { state: "ok"; token: string };

/** The saved bot token. "unreadable" means it was saved with another server key or changed in the database. */
export async function storedBotToken(): Promise<StoredToken> {
  const { data, error } = await serviceClient().from("app_secrets").select("value_encrypted").eq("key", BOT_TOKEN_KEY).maybeSingle();
  if (error) return missingTable(error) ? { state: "no-table" } : { state: "error" };
  if (!data) return { state: "none" };
  const token = openSecret((data as { value_encrypted: string }).value_encrypted);
  return token && cleanToken(token) ? { state: "ok", token } : { state: "unreadable" };
}

export async function botToken() {
  const t = await storedBotToken();
  return t.state === "ok" ? t.token : null;
}

export type TgFail = { ok: false; status: number; error: string; retryAfter?: number };
export type TgResult<T> = { ok: true; result: T } | TgFail;
export type TgCall = <T = unknown>(method: string, body: Record<string, unknown>) => Promise<TgResult<T>>;

/** A caller for one bot. `status` is Telegram's error code (403 blocked, 429 slow down…), or 0 when it couldn't be reached. */
export function botApi(token: string, timeoutMs = 8000): TgCall {
  const hide = (s: string) => s.split(token).join("…").slice(0, 300);
  return async <T,>(method: string, body: Record<string, unknown>): Promise<TgResult<T>> => {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } }
        | null;
      if (json?.ok) return { ok: true, result: json.result as T };
      return {
        ok: false, status: json?.error_code ?? res.status, error: hide(json?.description ?? `Telegram answered ${res.status}`),
        retryAfter: json?.parameters?.retry_after,
      };
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      return { ok: false, status: 0, error: timedOut ? "Telegram did not answer in time" : hide(e instanceof Error ? e.message : "Could not reach Telegram") };
    }
  };
}

export type BotInfo = { username: string; name: string };
let memo: { token: string; at: number; bot: BotInfo } | null = null;

/** The bot's @username (for the t.me link) and display name. Kept for ten minutes unless `fresh`. */
export async function botInfo(token: string, fresh = false): Promise<{ ok: true; bot: BotInfo } | TgFail> {
  if (!fresh && memo && memo.token === token && Date.now() - memo.at < 10 * 60_000) return { ok: true, bot: memo.bot };
  const r = await botApi(token, 5000)<{ username?: string; first_name?: string }>("getMe", {});
  if (!r.ok) return r;
  if (!r.result.username) return { ok: false, status: 0, error: "Telegram sent no bot username" };
  memo = { token, at: Date.now(), bot: { username: r.result.username, name: r.result.first_name ?? r.result.username } };
  return { ok: true, bot: memo.bot };
}
