"use server";

import { revalidatePath } from "next/cache";
import { sealSecret } from "@/lib/security/secret-box";
import { serviceClient } from "@/lib/supabase/admin";
import { absoluteUrl } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { getSettings } from "@/modules/content/queries";
import { fail, type Result } from "@/modules/crm/server/common";
import { deliverAlert } from "./alerts";
import { BOT_TOKEN_KEY, botApi, botIdOf, botInfo, botToken, cleanToken, storedBotToken } from "./bot";
import { collectTelegramConnections, readConnectCode } from "./connect";
import { plainConnectError, plainTelegramError, testAlert } from "./format";

const NO_BOT = "Add the Telegram bot first.";
const isId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);
const everyChat = () => serviceClient().from("telegram_chats").delete().not("id", "is", null);

/**
 * "Connect bot": check the pasted token with Telegram, then keep it encrypted. A token for a different bot clears the
 * list, because a new bot can't message people who pressed Start on the old one. The token never goes back to the page.
 */
export async function saveTelegramBotAction(raw: string): Promise<Result<{ username: string }>> {
  const admin = await requireAdmin("system");
  const token = cleanToken(String(raw ?? ""));
  if (!token) return fail("That doesn't look like a bot token. Copy the whole token BotFather sent, such as 123456789:AAH…", { token: "Check the token" });
  const info = await botInfo(token, true);
  if (!info.ok) {
    if (info.status === 401 || info.status === 404) return fail("Telegram doesn't know this token. Copy it again from @BotFather.", { token: "Telegram doesn't know this token" });
    return fail(info.status === 0 ? "Telegram didn't answer. Try again in a minute." : plainConnectError(info));
  }
  // A bot that sends its messages to a webhook can't be read by the admin, so Start would never connect anyone.
  const hook = await botApi(token, 5000)<{ url?: string }>("getWebhookInfo", {});
  if (hook.ok && hook.result.url) return fail("This bot already sends its messages to another program (a webhook). Make a new bot for this website with @BotFather.");

  const before = await storedBotToken();
  if (before.state === "no-table") return fail("Telegram alerts need one update to the database first.");
  const otherBot = before.state === "ok" && botIdOf(before.token) !== botIdOf(token);
  const db = serviceClient();
  const { error } = await db.from("app_secrets")
    .upsert({ key: BOT_TOKEN_KEY, value_encrypted: sealSecret(token), updated_by: admin.email }, { onConflict: "key" });
  if (error) return fail("Could not save the bot. Try again.");
  if (otherBot) await everyChat();
  await audit(admin, "telegram_bot_saved", "app_secrets", null, { bot: info.bot.username, replaced: before.state === "ok", other_bot: otherBot });
  revalidatePath("/admin/telegram");
  return { ok: true, data: { username: info.bot.username } };
}

/** "Remove bot": alerts stop and the list is cleared. A bot can be added again later. */
export async function removeTelegramBotAction(): Promise<Result> {
  const admin = await requireAdmin("system");
  const db = serviceClient();
  const { error } = await db.from("app_secrets").delete().eq("key", BOT_TOKEN_KEY);
  if (error) return fail("Could not remove the bot. Try again.");
  await everyChat();
  await audit(admin, "telegram_bot_removed", "app_secrets", null, null);
  revalidatePath("/admin/telegram");
  return { ok: true };
}

/** Asked every few seconds while the Telegram alerts page waits for someone to press Start; answers with their name once they have. */
export async function checkTelegramConnectAction(code: string): Promise<Result<{ name: string | null }>> {
  const admin = await requireAdmin("system");
  const token = await botToken();
  if (!token) return fail(NO_BOT);
  const read = readConnectCode(token, String(code));
  if (!read.ok) return fail(read.reason === "expired" ? "This link has expired. Reload the page for a new one." : "This link isn't valid. Reload the page.");
  const collected = await collectTelegramConnections(token);
  // Telegram not answering for a moment (status 0) is not a reason to stop waiting; the page asks again shortly.
  if (!collected.ok && collected.status !== 0) return fail(plainConnectError(collected));
  const { data } = await serviceClient().from("telegram_chats").select("id, name").eq("connect_nonce", read.nonce)
    .order("updated_at", { ascending: false }).limit(1);
  const row = data?.[0] as { id: string; name: string } | undefined;
  if (!row) return { ok: true, data: { name: null } };
  await audit(admin, "telegram_connect", "telegram_chats", row.id, { name: row.name });
  revalidatePath("/admin/telegram");
  return { ok: true, data: { name: row.name } };
}

/** "Send test" on one connected chat. */
export async function sendTelegramTestAction(id: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!isId(id)) return fail("Unknown chat");
  const token = await botToken();
  if (!token) return fail(NO_BOT);
  const db = serviceClient();
  const { data: chat } = await db.from("telegram_chats").select("id, chat_id, name").eq("id", id).maybeSingle();
  if (!chat) return fail("This chat is no longer connected.");
  const { site } = await getSettings();
  const r = await deliverAlert(botApi(token), Number(chat.chat_id), testAlert(site.name, absoluteUrl("/admin")));
  const error = r.ok ? null : plainTelegramError(r);
  await db.from("telegram_chats").update(r.ok ? { last_sent_at: new Date().toISOString(), last_error: null } : { last_error: error }).eq("id", chat.id);
  await audit(admin, "telegram_test", "telegram_chats", chat.id, { name: chat.name, sent: r.ok });
  revalidatePath("/admin/telegram");
  return error ? fail(error) : { ok: true };
}

/** "Remove": the chat stops getting alerts. Connecting again later works with a new link. */
export async function removeTelegramChatAction(id: string): Promise<Result> {
  const admin = await requireAdmin("system");
  if (!isId(id)) return fail("Unknown chat");
  const { data, error } = await serviceClient().from("telegram_chats").delete().eq("id", id).select("name");
  if (error) return fail("Could not remove this chat.");
  if (!data?.length) return fail("This chat was already removed.");
  await audit(admin, "telegram_remove", "telegram_chats", id, { name: (data[0] as { name: string }).name });
  revalidatePath("/admin/telegram");
  return { ok: true };
}
