"use client";

import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

/**
 * Every dialog is a sheet from the bottom on phones and a centred pop-up from 640px wide (tablets, laptops and the
 * app's own browser pane). `side` only sets how wide the pop-up may grow: "center" for large forms, "bottom" for
 * short confirmations.
 */
export function DialogContent({ title, description, children, side = "center", className }: { title: string; description?: string; children: ReactNode; side?: "center" | "bottom"; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="dialog-overlay fixed inset-0 z-50 bg-ink/50" />
      <D.Content
        data-lenis-prevent
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[var(--dlg-r)] bg-white p-5 [box-shadow:var(--pop-shadow)] focus:outline-none",
          "sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--dlg-r)] sm:p-6",
          side === "center" ? "sm:w-[calc(100vw-2rem)] sm:max-w-3xl" : "sm:w-[calc(100vw-3rem)] sm:max-w-lg",
          className,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="[font-family:var(--dlg-title-font)] [font-size:var(--dlg-title-fs)] leading-snug [font-weight:var(--dlg-title-fw)] text-ink">{title}</D.Title>
            {description && <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>}
          </div>
          <D.Close className="grid size-9 place-items-center rounded-[var(--dlg-close-r)] text-muted transition-colors hover:bg-surface hover:text-ink" aria-label="Close">
            <X className="size-5" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}
