import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";

export interface OutboxRow {
  id: string;
  to_email: string;
  subject: string;
  html: string;
  text_body: string | null;
  attempts: number;
  max_attempts: number;
}

export type Transport = (msg: { to: string; subject: string; html: string; text?: string; idempotencyKey: string }) => Promise<{ id: string }>;

export function resendTransport(): Transport | null {
  if (!env.RESEND_API_KEY) return null;
  const resend = new Resend(env.RESEND_API_KEY);
  return async (m) => {
    const { data, error } = await resend.emails.send(
      { from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text },
      { idempotencyKey: m.idempotencyKey },
    );
    if (error || !data) throw new Error(error?.message ?? "Unknown email provider error");
    return { id: data.id };
  };
}

/** Exponential backoff: 1, 4, 16, 64… minutes, capped at 6 hours. */
export const backoffMinutes = (attempts: number) => Math.min(4 ** Math.max(0, attempts - 1), 360);

/** Deliver one claimed row and compute its next state. Never throws. */
export async function deliver(row: OutboxRow, transport: Transport | null, now = new Date()) {
  if (!transport) {
    return { status: "failed" as const, last_error: "Email provider not configured", next_attempt_at: new Date(now.getTime() + 15 * 60_000).toISOString() };
  }
  try {
    const { id } = await transport({ to: row.to_email, subject: row.subject, html: row.html, text: row.text_body ?? undefined, idempotencyKey: `outbox-${row.id}` });
    return { status: "sent" as const, provider_id: id, sent_at: now.toISOString(), last_error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 500) : "Send failed";
    const dead = row.attempts >= row.max_attempts;
    return {
      status: dead ? ("dead" as const) : ("failed" as const),
      last_error: message,
      next_attempt_at: new Date(now.getTime() + backoffMinutes(row.attempts) * 60_000).toISOString(),
    };
  }
}

/** Claim due emails (SKIP LOCKED) and send them. Safe to run concurrently. */
export async function processOutbox(limit = 20) {
  const db = serviceClient();
  const { data, error } = await db.rpc("claim_email_batch", { p_limit: limit });
  if (error) throw new Error(error.message);
  const transport = resendTransport();
  const results = { sent: 0, failed: 0 };
  for (const row of (data ?? []) as OutboxRow[]) {
    const update = await deliver(row, transport);
    await db.from("email_outbox").update(update).eq("id", row.id);
    if (update.status === "sent") results.sent++;
    else results.failed++;
  }
  return results;
}

/** Re-queue a specific email (admin "resend"). */
export async function requeueEmail(id: string) {
  await serviceClient().from("email_outbox")
    .update({ status: "queued", next_attempt_at: new Date().toISOString(), attempts: 0, last_error: null })
    .eq("id", id);
}
