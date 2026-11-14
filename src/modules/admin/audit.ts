import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { requestMeta } from "@/lib/security/request";

const REDACT = new Set(["password", "token", "secret", "view_token_hash", "access_token_hash", "html"]);

function redact(v: unknown): unknown {
  if (!v || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(redact);
  return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, REDACT.has(k) ? "[redacted]" : redact(val)]));
}

export async function audit(actor: { id: string | null; email: string }, action: string, entity: string, entityId: string | null, diff: unknown) {
  const { ip } = await requestMeta();
  const { error } = await serviceClient().from("audit_logs").insert({
    actor_id: actor.id, actor_email: actor.email, action, entity, entity_id: entityId, diff: redact(diff) ?? null, ip,
  });
  if (error) console.error("audit log failed", error.message);
}
