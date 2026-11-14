"use client";

import * as C from "@radix-ui/react-checkbox";
import * as Sw from "@radix-ui/react-switch";
import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ToggleProps {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  /** Accessible name when the toggle has no visible label. */
  "aria-label"?: string;
}

function Row({ id, label, description, children, className, disabled }: { id: string; label?: ReactNode; description?: ReactNode; children: ReactNode; className?: string; disabled?: boolean }) {
  if (!label) return <>{children}</>;
  return (
    <div className={cn("flex items-start gap-3", disabled && "opacity-60", className)}>
      {children}
      <label htmlFor={id} className="min-w-0 cursor-pointer select-none">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </label>
    </div>
  );
}

/** Custom checkbox (consents, multi-choice lists). */
export function Checkbox({ checked, onCheckedChange, label, description, disabled, id, className, ...aria }: ToggleProps) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <Row id={cid} label={label} description={description} className={className} disabled={disabled}>
      <C.Root
        id={cid}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        disabled={disabled}
        {...aria}
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-line bg-white transition-colors outline-none hover:border-brand-400 focus-visible:ring-4 focus-visible:ring-brand-100 aria-[invalid=true]:border-red-400 data-[state=checked]:border-brand-500 data-[state=checked]:bg-brand-500"
      >
        <C.Indicator className="text-white"><Check className="size-3.5" strokeWidth={3} /></C.Indicator>
      </C.Root>
    </Row>
  );
}

/** Custom on/off switch (Published, Enabled, Active…). */
export function Switch({ checked, onCheckedChange, label, description, disabled, id, className, ...aria }: ToggleProps) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <Row id={cid} label={label} description={description} className={className} disabled={disabled}>
      <Sw.Root
        id={cid}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        {...aria}
        className="relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-slate-200 transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100 data-[state=checked]:bg-brand-500"
      >
        <Sw.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform duration-200 data-[state=checked]:translate-x-[18px]" />
      </Sw.Root>
    </Row>
  );
}
