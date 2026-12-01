import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  label: string;
  render: (row: T) => ReactNode;
  align?: "right";
  /** Shown as the card title on phones (one column should set this). */
  primary?: boolean;
}

/** Read-only list: a table from `md` up, one card per row below `md`. */
export function SimpleTable<T>({ rows, columns, rowKey, rowHref, empty, footer }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; rowHref?: (r: T) => string; empty: ReactNode; footer?: ReactNode[];
}) {
  if (!rows.length) return <div className="px-4 py-10 text-center text-sm text-muted">{empty}</div>;
  const primary = columns.find((c) => c.primary) ?? columns[0]!;
  const cell = (c: Column<T>, r: T) => (c === primary && rowHref ? <Link href={rowHref(r)} className="font-semibold text-brand-700 hover:underline">{c.render(r)}</Link> : c.render(r));
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="border-b border-line/80 text-left text-xs text-muted">
            {columns.map((c) => <th key={c.label} scope="col" className={cn("px-4 py-2.5 font-semibold", c.align === "right" && "text-right")}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="hover:bg-surface/50">
              {columns.map((c) => <td key={c.label} className={cn("px-4 py-2.5 align-top", c.align === "right" && "text-right tabular-nums")}>{cell(c, r)}</td>)}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="border-t border-line font-semibold">
              {footer.map((x, i) => <td key={i} className={cn("px-4 py-2.5", columns[i]?.align === "right" && "text-right tabular-nums")}>{x}</td>)}
            </tr>
          </tfoot>
        )}
      </table>
      <ul className="divide-y divide-line/70 md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="space-y-1 px-4 py-3 text-sm">
            <div className="[overflow-wrap:anywhere]">{cell(primary, r)}</div>
            <dl className="space-y-0.5">
              {columns.filter((c) => c !== primary).map((c) => (
                <div key={c.label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-muted">{c.label}</dt>
                  <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{c.render(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
        {footer && (
          <li className="space-y-0.5 bg-surface/50 px-4 py-3 text-sm font-semibold">
            {footer.map((x, i) => (x !== "" && i > 0 ? <div key={i} className="flex justify-between gap-3"><span className="text-muted">{columns[i]?.label}</span><span>{x}</span></div> : null))}
          </li>
        )}
      </ul>
    </>
  );
}
