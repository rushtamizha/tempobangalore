import { ArrowUpRight, Infinity as Mark } from "lucide-react";

/** Who built the website: a gold badge at the bottom of every page, linked to the developer's own site. */
export function DeveloperBadge() {
  return (
    <a href="https://www.wepzite.in/" target="_blank" rel="noopener" className="dev-badge group inline-flex items-center gap-3 rounded-full py-1.5 pr-5 pl-1.5 text-left text-ink focus-visible:outline-white">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-amber-300"><Mark className="size-6" strokeWidth={2.5} aria-hidden /></span>
      <span className="leading-tight">
        <span className="block text-xs font-medium text-ink/75">Website developed by</span>{" "}
        <span className="block font-display text-lg font-extrabold tracking-tight">Wepzite.in</span>
      </span>
      <ArrowUpRight className="ml-1 size-5 transition-transform duration-300 group-hover:rotate-45" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
