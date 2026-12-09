/*
 * The blog's table block typed as text: one row per line, with | between cells. The first line holds the column
 * headings. Rows copied from a spreadsheet (tabs between cells) and Markdown tables (| a | b |) work too.
 */

export const TABLE_MAX_COLUMNS = 8;
export const TABLE_MAX_ROWS = 60;

/** Table data as text for the editor box. A table with nothing in it is an empty box. */
export function tableToText(columns: string[], rows: string[][]): string {
  const lines = [columns, ...rows];
  if (lines.every((r) => r.every((c) => !c.trim()))) return "";
  return lines.map((r) => r.map((c) => c.trim()).join(" | ")).join("\n");
}

/** Markdown's line under the headings, such as |---|:---:|. It isn't a row. */
const RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
  const t = line.trim();
  if (!t.includes("|") && line.includes("\t")) return line.split("\t").map((c) => c.trim());
  let parts = t.split("|");
  // "| a | b |" has an empty cell outside each end bar.
  if (t.startsWith("|")) parts = parts.slice(1);
  if (t.endsWith("|") && parts.length > 1) parts = parts.slice(0, -1);
  return parts.map((c) => c.trim());
}

/** The editor box's text back to headings and rows. Blank lines are skipped. */
export function textToTable(text: string): { columns: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !RULE.test(l));
  const [columns = [], ...rows] = lines.map(cells);
  return { columns, rows };
}
