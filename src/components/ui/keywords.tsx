import { Fragment } from "react";

/** The site's main keywords. Matches are wrapped in <span class="kw">; globals.css decides how they look. */
const KEYWORDS = /(Force Urbania|Tempo Travell?ers?|Urbanias?)/;

/**
 * Highlights the main keywords in a heading: yellow text on dark bands, a yellow marker on light backgrounds.
 * Only styling changes, so the heading text that search engines read stays exactly the same.
 */
export function Keywords({ text }: { text: string }) {
  const parts = text.split(KEYWORDS);
  if (parts.length === 1) return text;
  return parts.map((part, i) => (i % 2 ? <span key={i} className="kw">{part}</span> : <Fragment key={i}>{part}</Fragment>));
}
