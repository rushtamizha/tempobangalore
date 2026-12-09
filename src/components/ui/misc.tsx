import type { HTMLAttributes, ReactNode } from "react";
import { Keywords } from "@/components/ui/keywords";
import { cn } from "@/lib/utils";

export function Badge({ className, tone = "brand", ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: "brand" | "green" | "amber" | "red" | "slate" }) {
  const tones = {
    brand: "bg-brand-50 text-brand-700 ring-brand-100",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    amber: "bg-amber-50 text-amber-800 ring-amber-100",
    red: "bg-red-50 text-red-700 ring-red-100",
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
  };
  return <span data-badge={tone} className={cn("inline-flex items-center gap-1 rounded-[var(--tag-r)] px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", tones[tone], className)} {...p} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-slate-200/70", className)} aria-hidden />;
}

export function SectionHeading({ eyebrow, title, subtitle, align = "left", as: As = "h2" }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; align?: "left" | "center"; as?: "h1" | "h2" }) {
  return (
    <div className={cn("mb-8 max-w-2xl sm:mb-10", align === "center" && "mx-auto text-center")}>
      {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
      <As className="text-3xl font-bold text-ink sm:text-4xl">{typeof title === "string" ? <Keywords text={title} /> : title}</As>
      {subtitle && <p className="mt-3 text-base text-muted sm:text-lg">{subtitle}</p>}
    </div>
  );
}

export function Alert({ tone = "info", children, className }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode; className?: string }) {
  const tones = {
    info: "bg-brand-50 text-brand-900 border-brand-100",
    error: "bg-red-50 text-red-800 border-red-100",
    success: "bg-emerald-50 text-emerald-800 border-emerald-100",
    warn: "bg-amber-50 text-amber-900 border-amber-100",
  };
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm", tones[tone], className)}>{children}</div>;
}
