// Adapted from React Bits "ShinyText" (CSS-only, no JS cost).
import { cn } from "@/lib/utils";

export function ShinyText({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "animate-shine bg-[linear-gradient(110deg,var(--color-brand-600)_35%,var(--color-brand-300)_50%,var(--color-brand-600)_65%)] bg-[length:200%_100%] bg-clip-text text-transparent",
        className,
      )}
    >
      {children}
    </span>
  );
}
