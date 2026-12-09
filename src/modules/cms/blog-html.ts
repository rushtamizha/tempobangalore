import { escapeHtml, sanitizeRichText } from "@/lib/security/sanitize";
import type { Block } from "./blog-blocks";

/*
 * Helpers for blog post HTML. The render helpers run on sanitized HTML, so the markup they match is
 * predictable: lowercase tags and double-quoted attributes with escaped values.
 */

/**
 * Wrap each table so it can scroll sideways. Tables whose first row is all header cells also get a
 * data-label on every cell, which the CSS uses to show one card per row on phones.
 */
export function enhanceTables(html: string) {
  return html.replace(/<table(?:\s[^>]*)?>([\s\S]*?)<\/table>/g, (_, inner: string) => {
    const rows = inner.match(/<tr(?:\s[^>]*)?>[\s\S]*?<\/tr>/g) ?? [];
    const head = [...(rows[0] ?? "").matchAll(/<(t[hd])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)];
    const stack = rows.length > 1 && head.length > 1 && head.every((c) => c[1] === "th");
    if (!stack) return `<div class="prose-table"><table>${inner}</table></div>`;
    const labels = head.map((c) => c[2]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().replace(/"/g, "&quot;"));
    let row = 0;
    const body = inner.replace(/<tr(?:\s[^>]*)?>([\s\S]*?)<\/tr>/g, (_r, cells: string) => {
      if (row++ === 0) return `<tr class="head">${cells}</tr>`;
      let i = 0;
      return `<tr>${cells.replace(/<(t[hd])((?:\s[^>]*)?)>/g, (_m, tag: string, attrs: string) => `<${tag}${attrs} data-label="${labels[i++] ?? ""}">`)}</tr>`;
    });
    return `<div class="prose-table stack"><table>${body}</table></div>`;
  });
}

/** Admin-written HTML ready for the site: sanitized, tables wrapped for phones, images resized. */
export function renderRichText(html: string) {
  return optimizeImages(enhanceTables(sanitizeRichText(html)));
}

const WIDTHS = [640, 828, 1200, 1920];

/**
 * Resized copies of a Cloudinary image, made by Cloudinary. Other images, local files included, stay as they are:
 * Vercel's image optimiser isn't used.
 */
function resizer(src: string): ((w: number) => string) | null {
  if (src.startsWith("https://res.cloudinary.com/") && src.includes("/upload/")) {
    const format = src.includes("f_auto") ? "" : "f_auto,q_auto,";
    return (w) => src.replace("/upload/", `/upload/${format}c_limit,w_${w}/`);
  }
  return null;
}

/** Give body images a responsive srcset sized for the 48rem text column. */
export function optimizeImages(html: string) {
  return html.replace(/<img\s([^>]*?)\s*\/?>/g, (tag, attrs: string) => {
    const src = attrs.match(/\bsrc="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
    const at = src ? resizer(src) : null;
    if (!at) return tag;
    const rest = attrs.replace(/\bsrc="[^"]*"/, "").trim();
    const srcset = WIDTHS.map((w) => `${escapeHtml(at(w))} ${w}w`).join(", ");
    return `<img src="${escapeHtml(at(1200))}" srcset="${srcset}" sizes="(min-width: 1024px) 768px, 100vw" decoding="async" ${rest}>`;
  });
}

/** Plain-text summary of the first paragraph, used when a post has no description. */
export function textExcerpt(html: string, max = 160) {
  const first = html.match(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/)?.[1] ?? "";
  const text = first
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length).replace(/[,.;:]$/, "")}…`;
}

export interface LegacySection { kind: string; heading: string | null; is_enabled?: boolean; data: Record<string, unknown> | null }

type Row = Record<string, string | undefined>;
const list = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);

/**
 * Turn old page-builder blocks into HTML for the single content field. Vehicle cards and the fare
 * table stay separate (they show live data), and FAQ blocks are skipped because FAQs are stored apart.
 */
export function legacySectionsToHtml(sections: LegacySection[]) {
  const e = escapeHtml;
  return sections
    .filter((s) => s.is_enabled !== false)
    .map((s) => {
      const d = s.data ?? {};
      const h2 = s.heading ? `<h2>${e(s.heading)}</h2>` : "";
      switch (s.kind) {
        case "rich_text":
          return h2 + (typeof d.html === "string" ? d.html : "");
        case "itinerary":
          return `${h2}<ol>${list(d.stops).map((x) => `<li><strong>${e(x.title ?? "")}${x.duration ? ` (${e(x.duration)})` : ""}:</strong> ${e(x.description ?? "")}</li>`).join("")}</ol>`;
        case "attractions":
          return h2 + list(d.items).map((x) => `<h3>${e(x.name ?? "")}</h3>${x.image ? `<img src="${e(x.image)}" alt="${e(x.name ?? "")}">` : ""}${x.description ? `<p>${e(x.description)}</p>` : ""}`).join("");
        case "benefits":
          return `${h2}<ul>${list(d.items).map((x) => `<li><strong>${e(x.title ?? "")}:</strong> ${e(x.body ?? "")}</li>`).join("")}</ul>`;
        case "internal_links":
          return `${h2}<ul>${list(d.links).filter((l) => l.href).map((l) => `<li><a href="${e(l.href!)}">${e(l.label ?? l.href!)}</a></li>`).join("")}</ul>`;
        case "gallery":
          return h2 + list(d.images).filter((i) => i.url).map((i) => `<img src="${e(i.url!)}" alt="${e(i.alt ?? "")}">`).join("");
        case "comparison": {
          const cols = Array.isArray(d.columns) ? (d.columns as string[]) : [];
          const rows = Array.isArray(d.rows) ? (d.rows as string[][]) : [];
          return `${h2}<table><tbody><tr>${cols.map((c) => `<th>${e(c)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
        }
        case "cta": {
          const lead = [d.title, d.body].filter((x): x is string => typeof x === "string" && !!x);
          const href = typeof d.href === "string" && d.href.startsWith("/") ? d.href : "/book";
          const label = typeof d.label === "string" && d.label ? d.label : "Check fares";
          return `${lead.length ? `<p>${lead.map((t, i) => (i === 0 && lead.length > 1 ? `<strong>${e(t)}</strong>` : e(t))).join(" ")}</p>` : ""}<p><a class="cta-button" href="${e(href)}">${e(label)}</a></p>`;
        }
        case "booking_form":
          return `${h2}<p><a class="cta-button" href="/book">Check fares</a></p>`;
        default:
          return "";
      }
    })
    .join("");
}

// "&amp;" goes last, so "&amp;lt;" becomes "&lt;" and not "<".
const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => decode(tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? "");
const toText = (html: string) => decode(html.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const safeUrl = (u: string) => u.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20");

/** Inline HTML in the blocks' markup: a link becomes [text](url), strong **text**, em *text*, <br> a new line. */
function toInline(html: string) {
  const out = html
    .replace(/<\/?p(?:\s[^>]*)?>/g, " ")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<a\s[^>]*>([\s\S]*?)<\/a>/g, (a, inner: string) => {
      const href = attr(a, "href");
      const label = toText(inner).replace(/[[\]]/g, "");
      return href && label ? `[${label}](${safeUrl(href)})` : label;
    })
    .replace(/<(strong|b)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g, (_, _tag, inner: string) => (toText(inner) ? `**${toText(inner)}**` : ""))
    .replace(/<(em|i)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g, (_, _tag, inner: string) => (toText(inner) ? `*${toText(inner)}*` : ""))
    .replace(/<[^>]+>/g, "");
  return decode(out).replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
}

const TOP_LEVEL = /<(h[234]|p|ul|ol|table|blockquote|figure|pre)(?:\s[^>]*)?>([\s\S]*?)<\/\1>|<img\s[^>]*>/g;

/**
 * An older post's HTML as blocks, so it opens in the block editor. Headings, paragraphs, lists, tables,
 * photos, quotes and Book buttons come across; any other markup keeps its words.
 */
export function htmlToBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  const image = (tag: string, caption = "") => {
    const src = attr(tag, "src");
    if (src) blocks.push({ type: "image", src, alt: attr(tag, "alt"), caption });
  };
  for (const m of sanitizeRichText(html).matchAll(TOP_LEVEL)) {
    const [whole, tag, inner = ""] = m;
    switch (tag) {
      case undefined:
        image(whole);
        break;
      case "h2":
      case "h3":
      case "h4": {
        const text = toText(inner);
        if (text) blocks.push({ type: "heading", level: tag === "h2" ? 2 : 3, text });
        break;
      }
      case "p": {
        const button = inner.match(/^\s*(<a\s[^>]*\bclass="cta-button"[^>]*>)([\s\S]*?)<\/a>\s*$/);
        if (button) {
          blocks.push({ type: "button", label: toText(button[2]!) || "Check fares", href: attr(button[1]!, "href") || "/book" });
          break;
        }
        for (const img of inner.match(/<img\s[^>]*>/g) ?? []) image(img);
        const text = toInline(inner.replace(/<img\s[^>]*>/g, ""));
        if (text) blocks.push({ type: "paragraph", text });
        break;
      }
      case "ul":
      case "ol": {
        const items = [...inner.matchAll(/<li(?:\s[^>]*)?>([\s\S]*?)<\/li>/g)].map((li) => toInline(li[1]!)).filter(Boolean);
        if (items.length) blocks.push({ type: "list", ordered: tag === "ol", items: items.slice(0, 100) });
        break;
      }
      case "table": {
        const rows = [...inner.matchAll(/<tr(?:\s[^>]*)?>([\s\S]*?)<\/tr>/g)].map((r) =>
          [...r[1]!.matchAll(/<(t[hd])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map((c) => ({ head: c[1] === "th", html: c[2]! })).slice(0, 8));
        const first = rows[0] ?? [];
        const hasHead = rows.length > 1 && first.length > 0 && first.every((c) => c.head);
        const body = (hasHead ? rows.slice(1) : rows).map((r) => r.map((c) => toInline(c.html))).filter((r) => r.some(Boolean)).slice(0, 60);
        if (body.length) blocks.push({ type: "table", caption: "", columns: hasHead ? first.map((c) => toText(c.html)) : [], rows: body });
        break;
      }
      case "blockquote": {
        const paras = inner.match(/<p(?:\s[^>]*)?>[\s\S]*?<\/p>/g) ?? [inner];
        const text = paras.map(toInline).filter(Boolean).join("\n");
        if (text) blocks.push({ type: "quote", text, cite: "" });
        break;
      }
      case "figure": {
        const img = inner.match(/<img\s[^>]*>/)?.[0];
        if (img) image(img, toText(inner.match(/<figcaption(?:\s[^>]*)?>([\s\S]*?)<\/figcaption>/)?.[1] ?? ""));
        break;
      }
      case "pre": {
        const text = decode(inner.replace(/<[^>]+>/g, "")).trim();
        if (text) blocks.push({ type: "paragraph", text });
        break;
      }
    }
  }
  return blocks;
}
