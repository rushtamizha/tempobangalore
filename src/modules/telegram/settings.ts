import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { botInfo, storedBotToken, type BotInfo } from "./bot";
import { collectTelegramConnections, makeConnectCode } from "./connect";
import { plainConnectError } from "./format";

export type TelegramChatRow = {
  id: string; name: string; username: string | null; created_at: string; last_sent_at: string | null; last_error: string | null;
};

/** What Admin → Telegram alerts shows. */
export type TelegramSetup =
  | { state: "no-table" | "no-bot" }
  | { state: "bad-token" | "error"; error: string }
  | { state: "ready"; bot: BotInfo; link: string; code: string; chats: TelegramChatRow[]; notice: string | null };

const COLUMNS = "id, name, username, created_at, last_sent_at, last_error";
const readChats = () => serviceClient().from("telegram_chats").select(COLUMNS).order("created_at");

export async function telegramSetup(): Promise<TelegramSetup> {
  const stored = await storedBotToken();
  if (stored.state === "no-table") return { state: "no-table" };
  if (stored.state === "error") return { state: "error", error: "Could not read the Telegram settings. Reload the page." };
  if (stored.state === "none") return { state: "no-bot" };
  if (stored.state === "unreadable") return { state: "bad-token", error: "The saved bot token can't be read any more. Paste it again." };

  const info = await botInfo(stored.token);
  if (!info.ok) {
    return info.status === 401 || info.status === 404
      ? { state: "bad-token", error: "Telegram no longer accepts the saved bot token. Paste the current one from @BotFather." }
      : { state: "error", error: plainConnectError(info) };
  }
  const first = await readChats();
  if (first.error) return { state: "error", error: "Could not read the connected chats. Reload the page." };

  // Someone may have pressed Start from a shared link while this page was closed: connect them now.
  const collected = await collectTelegramConnections(stored.token);
  let chats = (first.data ?? []) as TelegramChatRow[];
  if (collected.ok && collected.connected > 0) {
    const again = await readChats();
    if (!again.error) chats = (again.data ?? []) as TelegramChatRow[];
  }
  const code = makeConnectCode(stored.token);
  return {
    state: "ready", bot: info.bot, code, link: `https://t.me/${info.bot.username}?start=${code}`, chats,
    notice: collected.ok ? null : plainConnectError(collected),
  };
}

/** For the Overview checklist: how many chats get alerts (0 before the table exists). */
export async function telegramChatCount() {
  const { count, error } = await serviceClient().from("telegram_chats").select("id", { count: "exact", head: true });
  return error ? 0 : count ?? 0;
}
