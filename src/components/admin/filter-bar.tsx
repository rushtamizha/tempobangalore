import type { ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

/**
 * Search and filters for admin lists.
 * Phones: search on top, the other filters folded behind a "Filters" toggle (open when any filter is active),
 * Apply and Reset side by side. Larger screens: everything in one wrapping row.
 * The toggle is a CSS-only checkbox, so list pages stay server components. Hidden filters still submit.
 */
export function AdminFilterBar({ id, search, filters, activeCount = 0, actions, children }: {
  /** Unique per page; ties the toggle label to its checkbox. */
  id: string;
  search: ReactNode;
  filters?: ReactNode;
  activeCount?: number;
  actions: ReactNode;
  /** Hidden inputs that should travel with the form. */
  children?: ReactNode;
}) {
  return (
    <form role="search" className="flex flex-col gap-2 border-b border-line/80 bg-surface/30 p-3 sm:flex-row sm:flex-wrap sm:items-center">
      {children}
      {search}
      {filters && (
        <>
          <input type="checkbox" id={id} className="peer sr-only" defaultChecked={activeCount > 0} />
          <label
            htmlFor={id}
            className="flex h-10 cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink select-none peer-focus-visible:ring-4 peer-focus-visible:ring-brand-100 sm:hidden"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-muted" aria-hidden /> Filters
              {activeCount > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold text-white tabular-nums">{activeCount}</span>
              )}
            </span>
            <ChevronDown className="size-4 text-muted" aria-hidden />
          </label>
          {/* max-sm only: on larger screens the filters always sit in the row (display: contents). */}
          <div className="contents max-sm:hidden max-sm:flex-col max-sm:gap-2 max-sm:peer-checked:flex">{filters}</div>
        </>
      )}
      <div className="grid grid-cols-2 gap-2 sm:contents">{actions}</div>
    </form>
  );
}
