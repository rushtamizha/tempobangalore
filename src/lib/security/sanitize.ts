import sanitizeHtml from "sanitize-html";

/** True for absolute http(s) links to another site. Paths, #anchors, mailto: and tel: stay internal. */
function isExternal(href: string | undefined) {
  if (!href || !/^https?:\/\//i.test(href)) return false;
  try {
    const host = new URL(href).hostname.toLowerCase();
    return host !== "ttbooking.in" && !host.endsWith(".ttbooking.in");
  } catch {
    return true;
  }
}

/** Allow-list sanitizer for admin-authored rich text (blogs, page sections). */
export function sanitizeRichText(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["h2", "h3", "h4", "p", "br", "strong", "em", "u", "s", "ul", "ol", "li", "blockquote", "a", "img", "table", "thead", "tbody", "tr", "th", "td", "hr", "code", "pre", "figure", "figcaption"],
    allowedAttributes: {
      a: ["href", "title", "rel", "target"],
      img: ["src", "alt", "width", "height", "loading"],
      th: ["scope", "colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      "*": ["id"],
    },
    // The editor's "Book button" is a link with this class; every other class is dropped.
    allowedClasses: { a: ["cta-button"] },
    allowedSchemes: ["https", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tag, attribs) => {
        // Internal links never open a new tab; external ones always do, without passing ranking signals.
        const rest = Object.fromEntries(Object.entries(attribs).filter(([k]) => k !== "rel" && k !== "target"));
        return { tagName: "a", attribs: isExternal(attribs.href) ? { ...rest, rel: "noopener noreferrer nofollow", target: "_blank" } : rest };
      },
      img: (tag, attribs) => ({ tagName: "img", attribs: { ...attribs, loading: "lazy" } }),
    },
  });
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
