"use client";
// Adapted from React Bits "SpotlightCard": a soft radial highlight that follows the pointer.
// `glowBorder` adds the border-glow variant (the highlight also lights up the card edge).
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SpotlightCard({ children, className, glowBorder, as: Tag = "div" }: {
  children: ReactNode; className?: string; glowBorder?: boolean; as?: "div" | "article";
}) {
  const ref = useRef<HTMLElement>(null);
  return (
    <Tag
      ref={ref as never}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--x", `${e.clientX - r.left}px`);
        el.style.setProperty("--y", `${e.clientY - r.top}px`);
      }}
      className={cn(
        "group relative overflow-hidden before:pointer-events-none before:absolute before:inset-0 before:z-[1] before:opacity-0 before:transition-opacity before:duration-300 hover:before:opacity-100",
        "before:bg-[radial-gradient(420px_circle_at_var(--x,50%)_var(--y,50%),rgb(59_130_246/0.10),transparent_60%)]",
        glowBorder && "spot-border",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
