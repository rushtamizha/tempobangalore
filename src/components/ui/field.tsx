"use client";

import { AnimatePresence, m } from "framer-motion";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Accessible form field: label, hint and one concise message. A valid value gets a soft green border
 * (via data-valid) instead of an icon, so nothing overlaps the input text.
 * Children receive id/aria props via render function so any input type can be used.
 */
export function Field({
  label, error, hint, valid, required, className, children,
}: {
  label: string;
  error?: string;
  hint?: string;
  valid?: boolean;
  required?: boolean;
  className?: string;
  children: (a: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; "aria-required"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("relative flex flex-col gap-1.5", className)} data-valid={valid && !error ? "" : undefined}>
      <label htmlFor={id} className="flex items-center gap-1 text-[13px] font-semibold text-ink/80">
        {label}
        {required && <span className="text-brand-600" aria-hidden>*</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy, "aria-required": required || undefined })}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      <AnimatePresence initial={false}>
        {error && (
          <m.p
            id={`${id}-err`}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-xs font-medium text-red-600"
          >
            {error}
          </m.p>
        )}
      </AnimatePresence>
    </div>
  );
}
