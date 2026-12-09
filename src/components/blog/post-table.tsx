import { cn } from "@/lib/utils";
import type { BlockOf } from "@/modules/cms/blog-blocks";
import { InlineText } from "./inline-text";

/** A table with a header row turns into one card per row on phones (see .prose-table.stack in globals.css). */
export function PostTable({ block: b }: { block: Pick<BlockOf<"table">, "caption" | "columns" | "rows"> }) {
  const width = Math.max(b.columns.length, ...b.rows.map((r) => r.length));
  const head = b.columns.some(Boolean);
  const stack = head && width > 1;
  const cols = Array.from({ length: width }, (_, j) => j);
  return (
    <figure className="my-8">
      {b.caption && <figcaption className="mb-2 text-sm font-semibold text-ink">{b.caption}</figcaption>}
      <div className={cn("prose-table my-0", stack && "stack")}>
        <table>
          {head && <thead><tr className="head">{cols.map((j) => <th key={j} scope="col">{b.columns[j] ?? ""}</th>)}</tr></thead>}
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                {cols.map((j) => {
                  const label = stack ? b.columns[j] ?? "" : undefined;
                  const cell = <InlineText text={r[j] ?? ""} />;
                  return j === 0 && head
                    ? <th key={j} scope="row" data-label={label}>{cell}</th>
                    : <td key={j} data-label={label}>{cell}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
