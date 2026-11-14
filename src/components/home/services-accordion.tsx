"use client";

import { AnimatePresence, m } from "framer-motion";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { SmartImage } from "@/components/site/smart-image";
import { cn } from "@/lib/utils";
import type { Service } from "@/modules/content/types";

const ease = [0.16, 1, 0.3, 1] as const;

function ServiceImage({ s, priority, sizes }: { s: Service; priority?: boolean; sizes: string }) {
  return s.image_url
    ? <SmartImage src={s.image_url} alt={s.title} fill priority={priority} sizes={sizes} className="object-cover" />
    : <div className="size-full bg-gradient-to-br from-brand-100 to-brand-50" aria-hidden />;
}

/**
 * Services accordion. One item is always open. Desktop: list on the left, large image of the open
 * service on the right (crossfades). Phones: the image sits inside the open item.
 */
export function ServicesAccordion({ items }: { items: Service[] }) {
  const [open, setOpen] = useState(0);
  const uid = useId();
  const active = items[open] ?? items[0]!;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-stretch lg:gap-10">
      <ul className="divide-y divide-line/80 border-y border-line/80">
        {items.map((s, i) => {
          const isOpen = i === open;
          const panelId = `${uid}-panel-${i}`;
          const btnId = `${uid}-btn-${i}`;
          return (
            <li key={s.id} className="relative">
              {/* Accent bar on the open item */}
              <span className={cn("absolute top-0 bottom-0 left-0 w-0.5 rounded-full bg-brand-500 transition-opacity duration-300", isOpen ? "opacity-100" : "opacity-0")} aria-hidden />
              <h3>
                <button
                  id={btnId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(i)}
                  className="group flex w-full items-center gap-4 py-4 pl-4 text-left sm:py-5 sm:pl-5"
                >
                  <span className={cn("font-display text-sm font-bold tabular-nums transition-colors", isOpen ? "text-brand-600" : "text-muted/70")}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={cn("flex-1 text-base font-semibold transition-colors sm:text-lg", isOpen ? "text-ink" : "text-ink/70 group-hover:text-ink")}>{s.title}</span>
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full ring-1 transition-all duration-300",
                    isOpen ? "rotate-180 bg-brand-500 text-white ring-brand-500" : "text-muted ring-line group-hover:ring-brand-300 group-hover:text-brand-600")}>
                    <ChevronDown className="size-4" aria-hidden />
                  </span>
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <m.div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.35, ease }}
                    className="overflow-hidden"
                  >
                    <div className="pr-2 pb-5 pl-4 sm:pl-[3.75rem]">
                      <div className="relative mb-4 aspect-[16/10] overflow-hidden rounded-2xl bg-brand-50 lg:hidden">
                        <ServiceImage s={s} sizes="100vw" />
                      </div>
                      {s.description && <p className="max-w-md text-sm leading-relaxed text-muted sm:text-[15px]">{s.description}</p>}
                      {s.link_href && (
                        <Link href={s.link_href} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 ring-1 ring-brand-100 transition-colors hover:bg-brand-100">
                          Explore service<span className="sr-only">: {s.title}</span> <ArrowUpRight className="size-4" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>

      {/* Desktop image panel for the open service */}
      <div className="relative hidden min-h-[26rem] overflow-hidden rounded-[var(--radius-card)] bg-brand-50 lg:block" aria-hidden>
        <AnimatePresence initial={false}>
          <m.div
            key={active.id}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease }}
            className="absolute inset-0"
          >
            <ServiceImage s={active} priority={open === 0} sizes="(min-width:1024px) 50vw, 0px" />
          </m.div>
        </AnimatePresence>
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/70 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.14em] text-amber-300 uppercase">{String(open + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</p>
            <p className="mt-1 truncate text-2xl font-bold text-white">{active.title}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
