import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { INLINE_TOKEN, linkTarget } from "@/modules/cms/blog-blocks";

function inline(line: string, key: string) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE_TOKEN)) {
    const [, label, url, bold, italic] = m;
    if (m.index > last) parts.push(line.slice(last, m.index));
    const k = `${key}-${m.index}`;
    if (label !== undefined) {
      const t = linkTarget(url!);
      parts.push(
        !t ? label
          : t.internal ? <Link key={k} href={t.href}>{label}</Link>
          : <a key={k} href={t.href} {...(t.href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{label}</a>,
      );
    } else parts.push(bold !== undefined ? <strong key={k}>{bold}</strong> : <em key={k}>{italic}</em>);
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

/**
 * Text written in the admin, with [links](url), **bold** and *italic* and its line breaks. No HTML from the
 * database reaches the page, so nothing needs sanitising.
 */
export function InlineText({ text }: { text: string }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {inline(line, String(i))}
    </Fragment>
  ));
}
