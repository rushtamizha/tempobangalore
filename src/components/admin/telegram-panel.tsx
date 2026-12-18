"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { useConfirm } from "@/components/admin/confirm";
import { formatDate, formatDateTime } from "@/lib/utils";
import {
  checkTelegramConnectAction, removeTelegramBotAction, removeTelegramChatAction, saveTelegramBotAction, sendTelegramTestAction,
} from "@/modules/telegram/actions";
import type { BotInfo } from "@/modules/telegram/bot";
import { LINK_HOURS } from "@/modules/telegram/format";
import type { TelegramChatRow, TelegramSetup } from "@/modules/telegram/settings";
import { useCrmAction } from "./crm/use-crm-form";
import { FormRow, Panel } from "./ui";

/** How long the page keeps asking whether someone pressed Start after Connect or Copy. */
const WAIT_MINUTES = 10;

const link = "font-medium text-brand-600 hover:underline";

/**
 * Admin → Telegram alerts: the bot that sends the alerts (its token is pasted here and kept encrypted), who gets a
 * Telegram message for each new enquiry and booking request, and how to add someone.
 */
export function TelegramAlerts({ setup }: { setup: TelegramSetup }) {
  switch (setup.state) {
    case "no-table":
      return <Alert tone="warn">Telegram alerts need one update to the database before a bot can be added.</Alert>;
    case "error":
      return <Alert tone="error">{setup.error}</Alert>;
    case "no-bot":
    case "bad-token":
      return (
        <Panel title="Add your bot" description="Alerts come from a Telegram bot that belongs to the business.">
          <div className="space-y-4">
            {setup.state === "bad-token" && <Alert tone="error">{setup.error}</Alert>}
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink/80 marker:text-muted">
              <li>In Telegram, open <a href="https://t.me/BotFather" target="_blank" rel="noopener" className={link}>@BotFather</a> and send /newbot.</li>
              <li>Give the bot a name, such as TTBooking alerts, and a username that ends in “bot”.</li>
              <li>BotFather replies with a token. Paste it below and press Connect bot.</li>
            </ol>
            <BotTokenForm />
          </div>
        </Panel>
      );
    case "ready":
      return (
        <>
          <Panel title="Who gets alerts" description="Each person connects their own Telegram. Everyone on this list gets every alert.">
            <div className="space-y-4">
              {setup.notice && <Alert tone="warn">{setup.notice}</Alert>}
              {setup.chats.length ? (
                <ul className="space-y-2">{setup.chats.map((c) => <ChatRow key={c.id} chat={c} />)}</ul>
              ) : (
                <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No one gets alerts yet.</p>
              )}
              <ConnectBox link={setup.link} code={setup.code} />
            </div>
          </Panel>
          <BotPanel bot={setup.bot} />
        </>
      );
  }
}

/** The pasted token goes to the server once; the page never gets it back. */
function BotTokenForm({ label = "Bot token", onSaved, onCancel }: { label?: string; onSaved?: () => void; onCancel?: () => void }) {
  const [token, setToken] = useState("");
  const act = useCrmAction();
  const save = (e: FormEvent) => {
    e.preventDefault();
    act.run(() => saveTelegramBotAction(token), "Bot connected", () => { setToken(""); onSaved?.(); });
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <FormRow label={label} htmlFor="telegram-token" help="It is kept encrypted and never shown here again.">
        <Input
          id="telegram-token" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true"
          placeholder="123456789:AAH…" value={token} onChange={(e) => setToken(e.target.value)} aria-invalid={act.msg?.ok === false || undefined}
        />
      </FormRow>
      <div className={onCancel ? "grid grid-cols-2 gap-2 sm:flex" : "grid grid-cols-1 sm:flex"}>
        <Button type="submit" variant="secondary" loading={act.pending} disabled={!token.trim()}>Connect bot</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
    </form>
  );
}

function BotPanel({ bot }: { bot: BotInfo }) {
  const [changing, setChanging] = useState(false);
  const remove = useCrmAction();
  const ask = useConfirm();
  const onRemove = async () => {
    const yes = await ask({
      title: "Remove the bot?",
      description: "Telegram alerts stop and everyone on the list is removed. You can add a bot again later.",
      confirmLabel: "Remove bot", danger: true,
    });
    if (yes) remove.run(() => removeTelegramBotAction(), "Bot removed");
  };
  return (
    <Panel
      title="Bot"
      description={<>Alerts come from <a href={`https://t.me/${bot.username}`} target="_blank" rel="noopener" className={link}>@{bot.username}</a>.</>}
    >
      {changing ? (
        <div className="space-y-3">
          <p className="text-sm text-ink/80">Paste a new token from @BotFather. If it belongs to a different bot, everyone on the list connects again.</p>
          <BotTokenForm label="New bot token" onSaved={() => setChanging(false)} onCancel={() => setChanging(false)} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button size="sm" variant="outline" onClick={() => setChanging(true)}>Change bot</Button>
          <Button size="sm" variant="danger-soft" loading={remove.pending} onClick={onRemove}>Remove the bot</Button>
        </div>
      )}
      {remove.msg && !remove.msg.ok && <Alert className="mt-3" tone="error">{remove.msg.text}</Alert>}
    </Panel>
  );
}

function ChatRow({ chat }: { chat: TelegramChatRow }) {
  const test = useCrmAction();
  const remove = useCrmAction();
  const ask = useConfirm();
  const onRemove = async () => {
    const yes = await ask({
      title: `Stop alerts to ${chat.name}?`,
      description: "Their Telegram stops getting new enquiries and booking requests. They can connect again with a new link.",
      confirmLabel: "Remove", danger: true,
    });
    if (yes) remove.run(() => removeTelegramChatAction(chat.id), "Removed");
  };
  return (
    <li className="rounded-xl border border-line p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-sm font-medium text-ink">
            {chat.name}{chat.username && <span className="ml-1.5 font-normal text-muted">@{chat.username}</span>}
          </p>
          <p className="text-xs text-muted">
            Connected {formatDate(chat.created_at)}{chat.last_sent_at ? ` · last message ${formatDateTime(chat.last_sent_at)}` : ""}
          </p>
          {chat.last_error && <p className="text-xs text-red-600 [overflow-wrap:anywhere]">{chat.last_error}</p>}
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
          <Button size="sm" variant="outline" loading={test.pending} onClick={() => test.run(() => sendTelegramTestAction(chat.id), "Sent. Check Telegram.")}>
            <Send aria-hidden /> Send test
          </Button>
          <Button size="sm" variant="danger-soft" loading={remove.pending} onClick={onRemove}>Remove</Button>
        </div>
      </div>
      {test.msg && <Alert className="mt-3" tone={test.msg.ok ? "success" : "error"}>{test.msg.text}</Alert>}
      {remove.msg && !remove.msg.ok && <Alert className="mt-3" tone="error">{remove.msg.text}</Alert>}
    </li>
  );
}

type Waiting = { code: string; link: string; until: number; shared: boolean };

/**
 * "Connect my Telegram" opens the bot from a link; the page then asks every few seconds whether that link's Start
 * has arrived, and right away when the person comes back to this tab. "Copy the link" waits the same way for someone
 * on the staff. Each new page load brings a new link.
 */
function ConnectBox({ link: currentLink, code }: { link: string; code: string }) {
  const [wait, setWait] = useState<Waiting | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = (shared: boolean) => {
    setDone(null);
    setError(null);
    setWait({ code, link: currentLink, until: Date.now() + WAIT_MINUTES * 60_000, shared });
  };

  useEffect(() => {
    if (!wait) return;
    let stopped = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (show: () => void) => { stopped = true; clearTimeout(timer); setWait(null); show(); };
    const tick = async () => {
      if (stopped || busy) return;
      if (Date.now() > wait.until) return finish(() => setError(`No one pressed Start in ${WAIT_MINUTES} minutes. Press Connect to try again.`));
      busy = true;
      clearTimeout(timer);
      try {
        const r = await checkTelegramConnectAction(wait.code);
        if (stopped) return;
        if (!r.ok) return finish(() => setError(r.error));
        const name = r.data?.name;
        if (name) return finish(() => setDone(name));
      } catch {
        // A dropped request: ask again on the next round.
      } finally {
        busy = false;
      }
      if (!stopped) timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 1500);
    const onShow = () => { if (document.visibilityState === "visible") void tick(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onShow); };
  }, [wait]);

  return (
    <div className="space-y-3 border-t border-line pt-4">
      {done && <Alert tone="success">{done} is connected. Telegram shows them a welcome message.</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      {wait ? (
        <div className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/50 p-3 sm:p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-brand-500 border-r-transparent" aria-hidden />
            {wait.shared ? "Waiting for them to press Start" : "Waiting for Start in Telegram"}
          </p>
          <p className="text-xs text-muted">
            {wait.shared
              ? "Send the link on WhatsApp or any chat. When they open it and press Start, they show on this list."
              : "Telegram opened in a new tab or in its app. Press Start in the chat with the bot, and you show on this list."}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:flex">
            <Button asChild size="sm" variant="outline"><a href={wait.link} target="_blank" rel="noopener">Open Telegram</a></Button>
            <CopyLink link={wait.link} label="Copy the link" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Button asChild variant="secondary">
            <a href={currentLink} target="_blank" rel="noopener" onClick={() => start(false)}><Send aria-hidden /> Connect my Telegram</a>
          </Button>
          <CopyLink link={currentLink} label="Copy the link for someone else" onCopied={() => start(true)} size="md" />
        </div>
      )}
      <p className="text-xs text-muted">A link works for {LINK_HOURS} hours. Anyone who opens it and presses Start gets the alerts, so send it only to your staff.</p>
    </div>
  );
}

function CopyLink({ link, label, onCopied, size = "sm" }: { link: string; label: string; onCopied?: () => void; size?: "sm" | "md" }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onCopied?.();
    } catch {
      // Clipboard blocked: show the link so it can be copied by hand.
      window.prompt("Copy this link", link);
      onCopied?.();
    }
  };
  return (
    <Button size={size} variant="outline" onClick={copy}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : label}
    </Button>
  );
}
