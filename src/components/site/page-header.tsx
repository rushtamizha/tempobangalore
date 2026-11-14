import type { ReactNode } from "react";
import { Keywords } from "@/components/ui/keywords";
import { cn } from "@/lib/utils";

/** Dark branded header band used at the top of inner pages (matches the homepage hero). */
export function PageHeader({ eyebrow, title, subtitle, children, className, align = "left" }: {
  eyebrow?: string; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; className?: string; align?: "left" | "center";
}) {
  return (
    <header className={cn("page-hero", className)}>
      <div className={cn("container-x pt-8 pb-10 sm:pt-12 sm:pb-12", align === "center" && "text-center")}>
        {children}
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-3xl leading-tight font-extrabold sm:text-4xl lg:text-5xl">{typeof title === "string" ? <Keywords text={title} /> : title}</h1>
        {subtitle && <p className={cn("mt-3 max-w-2xl text-base text-muted sm:text-lg", align === "center" && "mx-auto")}>{subtitle}</p>}
      </div>
    </header>
  );
}
