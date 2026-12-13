import { ArrowUpRight, CodeXml, PenTool } from "lucide-react";

/** One gold coin of the badge's mark; the dark ring separates the two where they overlap. */
const coin = "dev-badge-mark grid size-6 shrink-0 place-items-center rounded-full text-ink ring-2 ring-ink";

/**
 * Who built the website, at the bottom of every page and linked to the developer's site: one line in the footer's
 * own quiet style, lit by two small gold coins for what Wepzite does, code and UI/UX design, and the gold name.
 */
export function DeveloperBadge() {
  return (
    <a
      href="https://www.wepzite.in/"
      target="_blank"
      rel="noopener"
      className="group inline-flex items-center gap-2 rounded-full bg-white/[0.04] py-1 pr-3 pl-1 text-xs whitespace-nowrap text-white/70 ring-1 ring-amber-300/30 transition hover:bg-white/[0.08] hover:text-white hover:ring-amber-300/60 focus-visible:outline-white"
    >
      <span className="flex shrink-0 items-center" aria-hidden>
        <span className={`${coin} z-[1]`}><CodeXml className="size-3.5" strokeWidth={2.5} /></span>
        <span className={`${coin} -ml-1.5 [--glint-delay:0.25s]`}><PenTool className="size-3" strokeWidth={2.5} /></span>
      </span>
      <span>Website developed by <span className="font-semibold text-amber-300">Wepzite.in</span></span>
      <ArrowUpRight className="size-3.5 text-amber-300/80 transition-transform duration-300 group-hover:translate-x-px group-hover:-translate-y-px" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
