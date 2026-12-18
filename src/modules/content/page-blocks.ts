import { z } from "zod";
import { blockSchema, INLINE_TOKEN, linkTarget, NEW_BLOCK } from "@/modules/cms/blog-blocks";
import type { SiteSettings } from "./types";

/*
 * The content of About Us, the policies and the pages added in Admin → Content → Company & policy pages, as blocks.
 * Text blocks are the blog's: headings, paragraphs, lists, tables, photos, buttons, quotes and notes, with the same
 * **bold**, *italic* and [link](/page) markup. Pages add steps, points with icons, and live parts. A live part is
 * drawn from the fleet, the prices or Admin → Settings each time the page is shown, so it never goes out of date.
 *
 * Text may also hold {phone}, {whatsapp}, {email}, {hours} and {cancellation terms}. The page shows the value from
 * Admin → Settings in their place (see fillTokens), so a new phone number reaches every page at once.
 */

/** Icons for key facts and points, by a name the admin shows in plain words. src/components/info/page-icons.ts draws them. */
export const PAGE_ICONS = [
  "route", "clock", "wallet", "calendar-check", "calendar-x", "calendar-range", "message", "chat", "phone", "id-card",
  "star", "users", "bus", "map-pin", "shield", "hand-coins", "cookie", "eye-off", "receipt", "file-text",
] as const;
export type PageIcon = (typeof PAGE_ICONS)[number];
export const PAGE_ICON_LABELS: Record<PageIcon, string> = {
  route: "Road", clock: "Clock", wallet: "Wallet", "calendar-check": "Calendar with a tick", "calendar-x": "Calendar with a cross",
  "calendar-range": "Calendar", message: "Message", chat: "Chat", phone: "Phone", "id-card": "ID card", star: "Star", users: "People",
  bus: "Vehicle", "map-pin": "Map pin", shield: "Shield", "hand-coins": "Money in hand", cookie: "Cookie", "eye-off": "Eye crossed out",
  receipt: "Receipt", "file-text": "Document",
};

export interface LivePartInfo {
  label: string;
  /** What it shows and where its facts come from. */
  text: string;
  /** Takes the full width of the page, as the parts of About Us do. Others sit in a part of the page, under its heading. */
  wide: boolean;
  /** Has its own small line, title and text above it. */
  heading: boolean;
}

export const LIVE_PARTS = {
  "fare-sum": { label: "Fare sum", text: "Road distance there and back, times the rate per km, equals the fare. Adds a line when a vehicle has a minimum km a day.", wide: false, heading: false },
  "fare-example": { label: "Fare example on a map", text: "The road from Bengaluru to Chennai on a map, with the fare worked out at today's rates.", wide: false, heading: false },
  "fare-covers": { label: "What the fare covers", text: "What is in the fare and what is paid on top, from Settings, the driver prices and the state permits.", wide: false, heading: false },
  "local-packages": { label: "Local packages", text: "The hours and km of each local package in Settings.", wide: false, heading: false },
  "airport-ranges": { label: "Airport prices by km", text: "How airport transfers are priced, with the km ranges from Fleet → Airport prices.", wide: false, heading: false },
  rates: { label: "Current rates", text: "The rate table for every vehicle on the site, as on the fleet page.", wide: false, heading: false },
  "cancel-timeline": { label: "Cancellation timeline", text: "The free period and the charge, read from the cancellation terms in Settings.", wide: false, heading: false },
  fleet: { label: "Vehicle types", text: "A photo card for each vehicle type, linking to its page.", wide: true, heading: true },
  destinations: { label: "Places by road", text: "A map with the road distance from Bengaluru to nine places. Each opens the booking form.", wide: true, heading: true },
  reviews: { label: "Customer reviews", text: "The reviews from Content → Testimonials, with your Google rating.", wide: true, heading: false },
  "how-it-works": { label: "How booking works", text: "The booking steps, as on the home page.", wide: true, heading: false },
  "visit-us": { label: "Office and map", text: "Your address, hours and a map, from Settings.", wide: true, heading: true },
} as const satisfies Record<string, LivePartInfo>;
export type LivePart = keyof typeof LIVE_PARTS;
export const LIVE_PART_KEYS = Object.keys(LIVE_PARTS) as [LivePart, ...LivePart[]];

const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max.toLocaleString("en-IN")} characters`);

const stepsBlock = z.object({
  type: z.literal("steps"),
  items: z.array(z.object({ title: text(120, "each step's title"), text: text(600, "each step's text") })).max(8, "Use up to 8 steps"),
});
const pointsBlock = z.object({
  type: z.literal("points"),
  eyebrow: text(40, "the small line"), title: text(120, "the title"), text: text(300, "the text"),
  items: z.array(z.object({ icon: z.enum(PAGE_ICONS), title: text(120, "each point's title"), text: text(600, "each point's text") })).max(12, "Use up to 12 points"),
});
const liveBlock = z.object({
  type: z.literal("live"), part: z.enum(LIVE_PART_KEYS),
  eyebrow: text(40, "the small line"), title: text(120, "the title"), text: text(300, "the text"),
});

/** The blog's blocks and the page's own. Places, vehicle cards and booking boxes stay in blog posts. */
export const pageBlockSchema = z.discriminatedUnion("type", [...blockSchema.options, stepsBlock, pointsBlock, liveBlock])
  .refine((b) => !["place", "vehicles", "booking"].includes(b.type), "This block can only go in a blog post");
export const pageBlocksSchema = z.array(pageBlockSchema).max(120, "A page can have up to 120 blocks");
export type PageBlock = z.infer<typeof pageBlockSchema>;
export type PageBlockType = PageBlock["type"];
export type PageBlockOf<T extends PageBlockType> = Extract<PageBlock, { type: T }>;

/** The kinds of block the page editor offers, in its order. */
export const PAGE_BLOCK_TYPES = ["heading", "paragraph", "list", "steps", "points", "image", "table", "button", "note", "quote", "live"] as const;
export type EditablePageBlockType = (typeof PAGE_BLOCK_TYPES)[number];

export const NEW_PAGE_BLOCK: { [T in EditablePageBlockType]: () => PageBlockOf<T> } = {
  heading: NEW_BLOCK.heading, paragraph: NEW_BLOCK.paragraph, list: NEW_BLOCK.list, image: NEW_BLOCK.image, table: NEW_BLOCK.table,
  button: NEW_BLOCK.button, note: NEW_BLOCK.note, quote: NEW_BLOCK.quote,
  steps: () => ({ type: "steps", items: [{ title: "", text: "" }] }),
  points: () => ({ type: "points", eyebrow: "", title: "", text: "", items: [{ icon: "route", title: "", text: "" }] }),
  live: () => ({ type: "live", part: "rates", eyebrow: "", title: "", text: "" }),
};

/** True for blocks drawn across the full width of the page, between the parts with headings. */
export const isWide = (b: PageBlock) => b.type === "points" || (b.type === "live" && LIVE_PARTS[b.part].wide);

/** Drops empty blocks, empty points, steps and list lines, and empty table rows, which the editor leaves behind. */
export function cleanPageBlocks(blocks: PageBlock[]): PageBlock[] {
  return blocks.flatMap((b): PageBlock[] => {
    switch (b.type) {
      case "heading": case "paragraph": case "quote":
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
      case "steps": {
        const items = b.items.filter((s) => s.title || s.text);
        return items.length ? [{ ...b, items }] : [];
      }
      case "points": {
        const items = b.items.filter((p) => p.title || p.text);
        return items.length || b.title ? [{ ...b, items }] : [];
      }
      case "live":
        return LIVE_PARTS[b.part].heading ? [b] : [{ ...b, eyebrow: "", title: "", text: "" }];
      default:
        return [];
    }
  });
}

/** Saved blocks. A block that no longer fits is left out, so one bad entry can't break the page. */
export function readPageBlocks(raw: unknown): PageBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b) => {
    const r = pageBlockSchema.safeParse(b);
    return r.success ? [r.data] : [];
  });
}

/* ------------------------------------------------------------------ values from Settings */

export const PAGE_TOKENS = [
  { key: "phone", label: "Phone number" },
  { key: "whatsapp", label: "WhatsApp number" },
  { key: "email", label: "Email" },
  { key: "hours", label: "Opening hours" },
  { key: "cancellation terms", label: "Cancellation terms" },
] as const;
export type PageToken = (typeof PAGE_TOKENS)[number]["key"];
export type TokenValues = Record<PageToken, string>;

/** The values in Settings that {phone}, {whatsapp}, {email}, {hours} and {cancellation terms} stand for. */
export const tokenValues = (site: Pick<SiteSettings, "phone" | "whatsapp" | "email" | "hours" | "cancellationTerms">): TokenValues => ({
  phone: site.phone, whatsapp: site.whatsapp, email: site.email, hours: site.hours, "cancellation terms": site.cancellationTerms,
});

const TOKEN = /\{(phone|whatsapp|email|hours|cancellation terms)\}/gi;
const LINKED = /\[([^\]\n]+)\]\(\{(phone|whatsapp|email)\}\)/gi;

function tokenUrl(key: string, v: TokenValues) {
  if (key === "phone") return v.phone ? `tel:${v.phone.replace(/[^\d+]/g, "")}` : "";
  if (key === "whatsapp") return v.whatsapp ? `https://wa.me/${v.whatsapp.replace(/\D/g, "")}` : "";
  if (key === "email") return v.email ? `mailto:${v.email}` : "";
  return "";
}

/**
 * Text as the page shows it: {phone} and the others replaced by the values from Settings, and links to pages that
 * are no longer on the website left as plain words. With `links`, phone, WhatsApp and email become links, and
 * [words]({phone}) links the words. Without, everything is plain text (for key facts, the closing band and Google).
 */
export function fillTokens(s: string, v: TokenValues, { links = true, dead = [] }: { links?: boolean; dead?: readonly string[] } = {}): string {
  let out = s.replace(LINKED, (_, label: string, key: string) => {
    const url = tokenUrl(key.toLowerCase(), v);
    return links && url ? `[${label}](${url})` : label;
  });
  out = out.replace(TOKEN, (_, key: string) => {
    const k = key.toLowerCase() as PageToken;
    const value = v[k] ?? "";
    const url = tokenUrl(k, v);
    return links && url && value ? `[${value}](${url})` : value;
  });
  if (dead.length || !links) {
    out = out.replace(INLINE_TOKEN, (whole: string, label?: string, url?: string, bold?: string, italic?: string) => {
      if (!links) return label ?? bold ?? italic ?? whole;
      return label !== undefined && dead.includes(url!.split(/[?#]/)[0]!) ? label : whole;
    });
  }
  return out.replace(/[ \t]{2,}/g, " ");
}

/** A button or band link the site can open: a page on this site, or https, mailto and tel. */
export const isPageLink = (href: string) => linkTarget(href) !== null;
