import { Fragment } from "react";
import { textBlocks } from "@/lib/text-blocks";
import { cn } from "@/lib/utils";

/** Plain text from the admin, shown with the paragraphs, line breaks and bullet points it was typed with. */
export function TextBlocks({ text, className }: { text: string | null | undefined; className?: string }) {
  const blocks = textBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className={cn("space-y-4", className)}>
      {blocks.map((b, i) => {
        if (b.kind === "p") return <p key={i}>{b.lines.map((line, j) => <Fragment key={j}>{j > 0 && <br />}{line}</Fragment>)}</p>;
        const List = b.kind;
        return (
          <List key={i} className={cn("space-y-1.5 pl-5 marker:text-brand-500", List === "ul" ? "list-disc" : "list-decimal marker:font-semibold")}>
            {b.items.map((item, j) => <li key={j} className="pl-1">{item}</li>)}
          </List>
        );
      })}
    </div>
  );
}
