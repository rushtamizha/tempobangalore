import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Journey", "Your details", "Choose vehicle", "Review & submit"];

export function BookingSteps({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <nav aria-label="Booking progress" className="mb-6 sm:mb-8">
      <ol className="flex items-center gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < current ? "done" : n === current ? "current" : "todo";
          return (
            <li key={label} className="flex flex-1 items-center gap-2" aria-current={state === "current" ? "step" : undefined}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
                state === "done" && "bg-brand-500 text-white", state === "current" && "bg-brand-500 text-white ring-4 ring-brand-100", state === "todo" && "bg-surface text-muted")}>
                {state === "done" ? <Check className="size-4" aria-hidden /> : n}
              </span>
              <span className={cn("hidden text-sm font-semibold sm:inline", state === "todo" ? "text-muted" : "text-ink")}>{label}</span>
              <span className="sr-only sm:hidden">{label}{state === "done" ? " (completed)" : ""}</span>
              {n < STEPS.length && <span className={cn("h-0.5 flex-1 rounded-full", n < current ? "bg-brand-500" : "bg-line")} aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
