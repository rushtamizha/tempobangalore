/** A piece of plain text typed in the admin: a paragraph with its line breaks, or a list. */
export type TextBlock = { kind: "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[] };

/** "• item", "- item", "* item", "– item", "✓ item" and the like. */
const BULLET = /^[•●▪◦·*✓✔\-–—]\s+/;
/** "1. item" or "1) item". */
const NUMBERED = /^\d{1,2}[.)]\s+/;

/**
 * Splits plain text into paragraphs and lists the way it was typed: a blank line starts a new paragraph, lines that
 * start with a bullet or a number make a list, and line breaks inside a paragraph stay.
 */
export function textBlocks(text: string | null | undefined): TextBlock[] {
  const blocks: TextBlock[] = [];
  let lines: string[] = [];
  const endParagraph = () => {
    if (lines.length) blocks.push({ kind: "p", lines });
    lines = [];
  };
  for (const raw of (text ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      endParagraph();
      continue;
    }
    const marker = BULLET.exec(line) ?? NUMBERED.exec(line);
    if (!marker) {
      lines.push(line);
      continue;
    }
    endParagraph();
    const kind = BULLET.test(line) ? "ul" : "ol";
    const item = line.slice(marker[0].length).trim();
    const last = blocks.at(-1);
    // Items of one list stay together even with blank lines between them.
    if (last && last.kind !== "p" && last.kind === kind) last.items.push(item);
    else blocks.push({ kind, items: [item] });
  }
  endParagraph();
  return blocks;
}
