"use client";

import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
  /** Secondary text shown under the label in the menu (e.g. "busy until 5 Nov"). */
  hint?: ReactNode;
}

// Radix reserves "" for "no selection", so an "All / None" option is mapped to this sentinel internally.
const EMPTY = "__empty__";
const toInner = (v: string | undefined) => (v === "" || v === undefined ? EMPTY : v);
const toOuter = (v: string) => (v === EMPTY ? "" : v);

const triggerSize = { sm: "h-10 rounded-[var(--ctl-r)] px-3 text-sm", md: "h-[var(--ctl-h)] rounded-[var(--ctl-r)] px-3.5 text-[length:var(--ctl-fs)]" };

/**
 * Accessible custom select. Works controlled (`value` + `onValueChange`) or uncontrolled with `name` +
 * `defaultValue`, in which case it writes a hidden input so plain GET/filter forms submit the real value.
 */
export function Select({
  options, value, defaultValue, onValueChange, name, placeholder = "Select…", size = "md", icon, disabled, className,
  id, "aria-invalid": ariaInvalid, "aria-describedby": describedBy, "aria-label": ariaLabel, onBlur,
}: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  name?: string;
  placeholder?: string;
  size?: keyof typeof triggerSize;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
  onBlur?: () => void;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const hasOption = options.some((o) => o.value === current);

  return (
    <>
      <S.Root
        value={hasOption ? toInner(current) : undefined}
        onValueChange={(v) => { const out = toOuter(v); setInner(out); onValueChange?.(out); }}
        onOpenChange={(open) => { if (!open) onBlur?.(); }}
        disabled={disabled}
      >
        <S.Trigger
          id={id}
          aria-invalid={ariaInvalid}
          aria-describedby={describedBy}
          aria-label={ariaLabel}
          className={cn(
            "group flex w-full items-center gap-2.5 border border-line bg-white text-left text-ink transition-colors outline-none",
            "hover:border-brand-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-100 data-[state=open]:border-brand-500 data-[state=open]:ring-4 data-[state=open]:ring-brand-100",
            "disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-70 aria-[invalid=true]:border-red-400 data-[placeholder]:text-muted/70",
            triggerSize[size], className,
          )}
        >
          {icon && <span className="shrink-0 [&_svg]:size-4" aria-hidden>{icon}</span>}
          <span className="min-w-0 flex-1 truncate"><S.Value placeholder={placeholder} /></span>
          <S.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180" /></S.Icon>
        </S.Trigger>
        <S.Portal>
          <S.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            data-lenis-prevent
            className="popover-anim z-[60] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-line bg-white p-1 text-ink [box-shadow:var(--pop-shadow)]"
          >
            <S.Viewport>
              {options.map((o) => (
                <S.Item
                  key={o.value || EMPTY}
                  value={toInner(o.value)}
                  disabled={o.disabled}
                  className="relative flex cursor-pointer items-start gap-2 rounded-lg py-2 pr-8 pl-2.5 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-800 data-[state=checked]:font-semibold"
                >
                  <span className="min-w-0">
                    <S.ItemText>{o.label}</S.ItemText>
                    {o.hint && <span className="block text-xs font-normal text-muted">{o.hint}</span>}
                  </span>
                  <S.ItemIndicator className="absolute top-2.5 right-2.5"><Check className="size-4 text-brand-600" /></S.ItemIndicator>
                </S.Item>
              ))}
            </S.Viewport>
          </S.Content>
        </S.Portal>
      </S.Root>
      {name && <input type="hidden" name={name} value={current} />}
    </>
  );
}
