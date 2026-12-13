import { z } from "zod";
import { slugify } from "@/lib/utils";
import { bookableTrip, TRIP_TYPES, type TripType } from "@/modules/bookings/schemas";

/*
 * Blog posts are lists of blocks, so no HTML is written or stored by hand. This module is shared by the admin
 * editor (client), the save action, the post page and the SEO score.
 *
 * Text in paragraphs, list items, table cells, quotes, notes, places and FAQ answers may hold three kinds of
 * markup: [link text](/page or https://…), **bold** and *italic*. Everything else is plain text.
 */

export const NOTE_TONES = ["tip", "info", "warning"] as const;
export type NoteTone = (typeof NOTE_TONES)[number];
/** What a note says above its text when it has no title of its own. */
export const NOTE_LABELS: Record<NoteTone, string> = { tip: "Tip", info: "Good to know", warning: "Important" };

const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max.toLocaleString("en-IN")} characters`);
const slugs = z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(40);
const photo = z.string().trim().max(500)
  .refine((v) => !v || v.startsWith("https://") || /^\/(?!\/)/.test(v), "Upload the photo or paste an https:// link");

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), level: z.union([z.literal(2), z.literal(3)]), text: text(200, "the heading") }),
  z.object({ type: z.literal("paragraph"), text: text(5000, "a paragraph") }),
  z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(text(1000, "each point")).max(100) }),
  z.object({
    type: z.literal("table"), caption: text(200, "the table title"),
    columns: z.array(text(120, "each column heading")).max(8), rows: z.array(z.array(text(1000, "each cell")).max(8)).max(60),
  }),
  z.object({ type: z.literal("image"), src: photo, alt: text(160, "the photo description"), caption: text(300, "the caption") }),
  z.object({
    type: z.literal("button"), label: text(60, "the button text"),
    href: z.string().trim().max(500).refine((v) => !v || linkTarget(v) !== null, "Pick a page on this site or paste a full https:// address"),
  }),
  z.object({ type: z.literal("quote"), text: text(2000, "the quote"), cite: text(120, "the name") }),
  z.object({ type: z.literal("note"), tone: z.enum(NOTE_TONES), title: text(120, "the note title"), text: text(3000, "the note") }),
  z.object({
    type: z.literal("place"), name: text(120, "the place name"), image: photo, text: text(3000, "the description"),
    distance: text(80, "the distance"), time: text(80, "the time to spend"), best: text(80, "the best time"), book: z.boolean(),
  }),
  z.object({ type: z.literal("vehicles"), show: z.enum(["categories", "models"]), categories: slugs, models: slugs, fares: z.boolean() }),
  // Posts saved with a one-way trip open the outstation form, which is the only kind of outstation trip now.
  z.object({ type: z.literal("booking"), to: text(120, "the place"), trip: z.enum(TRIP_TYPES).transform((t) => bookableTrip(t)!), title: text(120, "the title"), text: text(500, "the text") }),
]);

export const blocksSchema = z.array(blockSchema).max(200, "A post can have up to 200 blocks");

export type Block = z.infer<typeof blockSchema>;
export type BlockType = Block["type"];
export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;

/** Saved blocks from the database. Anything that doesn't fit a block is skipped, so one bad row can't break a post. */
export function readBlocks(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b) => {
    const r = blockSchema.safeParse(b);
    return r.success ? [r.data] : [];
  });
}

/** Drops blocks with nothing in them, empty list points and empty table rows (an editor leaves these behind). */
export function cleanBlocks(blocks: Block[]): Block[] {
  return blocks.flatMap((b): Block[] => {
    switch (b.type) {
      case "heading":
      case "paragraph":
      case "quote":
        return b.text ? [b] : [];
      case "list": {
        const items = b.items.filter(Boolean);
        return items.length ? [{ ...b, items }] : [];
      }
      case "table": {
        const rows = b.rows.filter((r) => r.some(Boolean));
        return rows.length ? [{ ...b, rows }] : [];
      }
      case "image":
        return b.src ? [b] : [];
      case "button":
        return b.label && b.href ? [b] : [];
      case "note":
        return b.text || b.title ? [b] : [];
      case "place":
        return b.name ? [b] : [];
      default:
        return [b];
    }
  });
}

export const NEW_BLOCK: { [T in BlockType]: () => BlockOf<T> } = {
  heading: () => ({ type: "heading", level: 2, text: "" }),
  paragraph: () => ({ type: "paragraph", text: "" }),
  list: () => ({ type: "list", ordered: false, items: [] }),
  table: () => ({ type: "table", caption: "", columns: ["", ""], rows: [["", ""]] }),
  image: () => ({ type: "image", src: "", alt: "", caption: "" }),
  button: () => ({ type: "button", label: "Check fares", href: "/book" }),
  quote: () => ({ type: "quote", text: "", cite: "" }),
  note: () => ({ type: "note", tone: "tip", title: "", text: "" }),
  place: () => ({ type: "place", name: "", image: "", text: "", distance: "", time: "", best: "", book: false }),
  vehicles: () => ({ type: "vehicles", show: "categories", categories: [], models: [], fares: false }),
  booking: () => ({ type: "booking", to: "", trip: "round_trip", title: "", text: "" }),
};

/* ------------------------------------------------------------------ inline markup and links */

/** [link text](url) | **bold** | *italic*. Bold and italic must hug their words, so "2 * 3 * 4" stays plain. */
export const INLINE_TOKEN = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*(?!\s)([^*\n]+?)(?<!\s)\*\*|\*(?!\s)([^*\n]+?)(?<!\s)\*/g;

export const plainText = (s: string) => s.replace(INLINE_TOKEN, (_, label?: string, _url?: string, bold?: string, italic?: string) => label ?? bold ?? italic ?? "");

/** Site paths and #anchors stay on the site; https, mailto and tel links open as written; anything else is not a link. */
export function linkTarget(url: string): { href: string; internal: boolean } | null {
  if (/^\/(?!\/)/.test(url) || url.startsWith("#")) return { href: url, internal: true };
  if (/^(https:\/\/|mailto:|tel:)/i.test(url)) return { href: url, internal: false };
  return null;
}

/** What someone typed into a link box, as a working link: "example.com" gets https://, "book" becomes /book. */
export function normalizeHref(raw: string) {
  const v = raw.trim();
  if (!v) return "";
  if (/^http:\/\//i.test(v)) return `https://${v.slice(7)}`;
  if (/^(https:\/\/|mailto:|tel:|\/|#)/i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)) return `https://${v}`;
  return `/${v}`;
}

/** The booking form with the trip type and place filled in. */
export function bookingHref(to: string, trip: TripType = "round_trip") {
  const q = new URLSearchParams({ trip });
  if (to.trim()) q.set("to", to.trim());
  return `/book?${q}`;
}

export function bookingTitle(b: BlockOf<"booking">) {
  if (b.title) return b.title;
  if (b.to) return `Book a trip to ${b.to}`;
  return b.trip === "airport" ? "Book an airport transfer" : b.trip === "local" ? "Book a local trip in Bangalore" : "Book your trip";
}
export const BOOKING_TEXT = "Enter your pickup point and dates to see the fare for each vehicle.";

/** A place's filled-in facts, labelled, in a fixed order. */
export function placeFacts(b: BlockOf<"place">) {
  const all = [
    { key: "distance", label: "From Bangalore", value: b.distance },
    { key: "time", label: "Time to spend", value: b.time },
    { key: "best", label: "Best time to go", value: b.best },
  ] as const;
  return all.filter((f) => f.value);
}

/* ------------------------------------------------------------------ reading a saved post */

export interface PostHeading { index: number; id: string; text: string; level: 2 | 3 }

/**
 * Headings and place names with unique ids, in page order. The table of contents and the post share this
 * list. Places count as subheadings, so a "Places to visit" post lists every place.
 */
export function postHeadings(blocks: Block[]): PostHeading[] {
  const used = new Map<string, number>();
  return blocks.flatMap((b, index) => {
    const label = b.type === "heading" ? plainText(b.text) : b.type === "place" ? b.name : "";
    if (!label) return [];
    const base = slugify(label).replace(/^-+|-+$/g, "").slice(0, 60) || "section";
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return [{ index, id: n > 1 ? `${base}-${n}` : base, text: label, level: b.type === "heading" ? b.level : 3 }];
  });
}

/** Vehicle and category names by slug, so links in the HTML copy read "Urbania 13 Seater" instead of a slug. */
export interface VehicleNames { categories: Record<string, string>; models: Record<string, string> }

const fromSlug = (slug: string) => slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Inline markup as HTML: escaped text, safe links, bold, italic and line breaks. */
export function inlineHtml(s: string) {
  let out = "";
  let last = 0;
  for (const m of s.matchAll(INLINE_TOKEN)) {
    const [, label, url, bold, italic] = m;
    out += esc(s.slice(last, m.index));
    if (label !== undefined) {
      const t = linkTarget(url!);
      out += t ? `<a href="${esc(t.href)}">${esc(label)}</a>` : esc(label);
    } else out += bold !== undefined ? `<strong>${esc(bold)}</strong>` : `<em>${esc(italic!)}</em>`;
    last = m.index + m[0].length;
  }
  return (out + esc(s.slice(last))).replace(/\n/g, "<br>");
}

/**
 * The post as plain HTML. Saved in `body` for excerpts, older code and search engines' text checks, and used
 * by the SEO score. The site itself renders the blocks.
 */
export function blocksToHtml(blocks: Block[], names: VehicleNames = { categories: {}, models: {} }) {
  const cta = (href: string, label: string) => `<p><a class="cta-button" href="${esc(href)}">${esc(label)}</a></p>`;
  const links = (items: { href: string; label: string }[]) => `<ul>${items.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("")}</ul>`;
  return blocks.map((b) => {
    switch (b.type) {
      case "heading":
        return `<h${b.level}>${esc(plainText(b.text))}</h${b.level}>`;
      case "paragraph":
        return `<p>${inlineHtml(b.text)}</p>`;
      case "list": {
        const tag = b.ordered ? "ol" : "ul";
        return `<${tag}>${b.items.map((i) => `<li>${inlineHtml(i)}</li>`).join("")}</${tag}>`;
      }
      case "table": {
        const head = b.columns.some(Boolean) ? `<thead><tr>${b.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>` : "";
        const body = b.rows.map((r) => `<tr>${r.map((c) => `<td>${inlineHtml(c)}</td>`).join("")}</tr>`).join("");
        return `${b.caption ? `<p><strong>${esc(b.caption)}</strong></p>` : ""}<table>${head}<tbody>${body}</tbody></table>`;
      }
      case "image":
        return `<figure><img src="${esc(b.src)}" alt="${esc(b.alt)}">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`;
      case "button": {
        const t = linkTarget(b.href);
        return t ? cta(t.href, b.label) : "";
      }
      case "quote":
        return `<blockquote><p>${inlineHtml(b.text)}</p>${b.cite ? `<p>${esc(b.cite)}</p>` : ""}</blockquote>`;
      case "note":
        return `<p>${b.title ? `<strong>${esc(b.title)}</strong><br>` : ""}${inlineHtml(b.text)}</p>`;
      case "place": {
        const facts = placeFacts(b);
        return [
          `<h3>${esc(b.name)}</h3>`,
          b.image ? `<img src="${esc(b.image)}" alt="${esc(b.name)}">` : "",
          b.text ? `<p>${inlineHtml(b.text)}</p>` : "",
          facts.length ? `<ul>${facts.map((f) => `<li>${esc(f.label)}: ${esc(f.value)}</li>`).join("")}</ul>` : "",
          b.book ? cta(bookingHref(b.name), `Book a trip to ${b.name}`) : "",
        ].join("");
      }
      case "vehicles":
        return b.show === "categories"
          ? links(b.categories.length ? b.categories.map((s) => ({ href: `/fleet/${s}`, label: names.categories[s] ?? fromSlug(s) })) : [{ href: "/fleet", label: "Fleet" }])
          : links(b.models.length ? b.models.map((s) => ({ href: `/vehicles/${s}`, label: names.models[s] ?? fromSlug(s) })) : [{ href: "/fleet", label: "Fleet" }]);
      case "booking":
        return `<p><strong>${esc(bookingTitle(b))}</strong> ${esc(b.text || BOOKING_TEXT)}</p>${cta(bookingHref(b.to, b.trip), "Check fares")}`;
    }
  }).join("");
}

/** Number of words written in the blocks. The booking box's built-in title and text are left out. */
export function wordCount(blocks: Block[]) {
  const parts = blocks.flatMap((b) => {
    switch (b.type) {
      case "heading": case "paragraph": return [b.text];
      case "list": return b.items;
      case "table": return [b.caption, ...b.columns, ...b.rows.flat()];
      case "image": return [b.caption];
      case "quote": return [b.text, b.cite];
      case "note": return [b.title, b.text];
      case "place": return [b.name, b.text, b.distance, b.time, b.best];
      case "booking": return [b.title, b.text];
      default: return [];
    }
  });
  return plainText(parts.join(" ")).split(/\s+/).filter(Boolean).length;
}
