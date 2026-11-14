"use client";

import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, children, side = "center", className }: { title: string; description?: string; children: ReactNode; side?: "center" | "bottom"; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="dialog-overlay fixed inset-0 z-50 bg-ink/50" />
      <D.Content
        data-lenis-prevent
        className={cn(
          "fixed z-50 max-h-[92dvh] overflow-y-auto bg-white p-5 shadow-2xl focus:outline-none sm:p-6",
          side === "center"
            ? "top-1/2 left-1/2 w-[calc(100vw-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 rounded-3xl"
            : "inset-x-0 bottom-0 rounded-t-3xl md:top-1/2 md:right-auto md:bottom-auto md:left-1/2 md:w-[calc(100vw-3rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl",
          className,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="font-display text-xl font-bold">{title}</D.Title>
            {description && <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>}
          </div>
          <D.Close className="grid size-9 place-items-center rounded-full hover:bg-surface" aria-label="Close">
            <X className="size-5" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}
