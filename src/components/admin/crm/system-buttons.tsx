"use client";

import { useConfirm } from "@/components/admin/confirm";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { purgeTestDataAction, sendTestEmailAction } from "@/modules/crm/actions/system";
import { useState } from "react";
import { useCrmAction } from "./use-crm-form";

export function TestEmailButton() {
  const act = useCrmAction();
  const [result, setResult] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(async () => {
        const r = await sendTestEmailAction();
        if (r.ok && r.data) setResult(r.data.status === "sent" ? `Sent to ${r.data.to}. Check that inbox (and spam).` : `Not sent to ${r.data.to}: ${r.data.error ?? "still queued"}`);
        return r;
      }, "Done", () => {})}>Send a test email</Button>
      {result && <Alert tone={result.startsWith("Sent") ? "success" : "error"}>{result}</Alert>}
      {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
    </div>
  );
}

export function PurgeTestDataButton({ count }: { count: number }) {
  const act = useCrmAction();
  const ask = useConfirm();
  return (
    <div className="space-y-2">
      <Button size="sm" variant="danger-soft" disabled={!count} loading={act.pending}
        onClick={async () => { if (await ask({ title: `Delete ${count} test booking${count === 1 ? "" : "s"}?`, description: "Their documents and payments go with them. This can't be undone.", confirmLabel: "Delete test data", danger: true })) act.run(() => purgeTestDataAction(), "Test data removed"); }}>
        Remove test data
      </Button>
      {act.msg && <Alert tone={act.msg.ok ? "success" : "error"}>{act.msg.text}</Alert>}
    </div>
  );
}

/** A hosting setting name, copied with one click so it can be pasted into the hosting dashboard. */
export function EnvVarChip({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" aria-label={`Copy ${name}`} title="Copy"
      onClick={async () => {
        try { await navigator.clipboard.writeText(name); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked: the name stays visible to copy by hand */ }
      }}
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 font-mono text-xs text-ink transition-colors hover:border-ink/20">
      <span className="truncate">{name}</span>
      {copied ? <Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden /> : <Copy className="size-3.5 shrink-0 text-muted" aria-hidden />}
      <span className="sr-only" role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}
