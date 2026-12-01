"use client";

import { Copy, FileDown, Mail, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { emailDocumentAction, shareLinkAction } from "@/modules/crm/actions/documents";
import { whatsappLink } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { useCrmAction } from "./use-crm-form";

export type ShareType = "document" | "receipt" | "voucher" | "quotation";

/** Open the PDF, or send the customer a private link to it by email or WhatsApp. */
export function ShareMenu({ type, id, canSend = true, className }: { type: ShareType; id: string; canSend?: boolean; className?: string }) {
  const { run, msg, pending } = useCrmAction();
  const [copied, setCopied] = useState(false);

  const whatsapp = () => {
    // Open the tab during the click so the browser doesn't block it, then point it at WhatsApp.
    const w = window.open("about:blank", "_blank");
    run(async () => {
      const r = await shareLinkAction({ type, id });
      if (!r.ok) { w?.close(); return r; }
      const d = r.data!;
      if (w) w.location.href = whatsappLink(d.phone, d.message);
      return r;
    }, "WhatsApp opened with the message", () => {});
  };
  const copy = () => run(async () => {
    const r = await shareLinkAction({ type, id });
    if (r.ok && r.data) { await navigator.clipboard.writeText(r.data.url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    return r;
  }, "Link copied", () => {});

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Button asChild variant="outline" size="sm">
        <a href={`/api/admin/documents/${type}/${id}`} target="_blank" rel="noopener"><FileDown aria-hidden /> PDF</a>
      </Button>
      {canSend && (
        <>
          <Button type="button" variant="outline" size="sm" loading={pending} onClick={() => run(() => emailDocumentAction({ type, id }), "Email queued")}><Mail aria-hidden /> Email</Button>
          <Button type="button" variant="success" size="sm" disabled={pending} onClick={whatsapp}><MessageCircle aria-hidden /> WhatsApp</Button>
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={copy}><Copy aria-hidden /> {copied ? "Copied" : "Copy link"}</Button>
        </>
      )}
      {msg && <span role="status" className={cn("basis-full text-xs", msg.ok ? "text-emerald-700" : "text-red-600")}>{msg.text}</span>}
    </div>
  );
}
