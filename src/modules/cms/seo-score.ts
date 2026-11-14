/*
 * SEO score for blog posts and SEO pages (0-100). Runs live in the editors and on the admin lists.
 * Fifteen plain checks, each with a tip a non-technical writer can act on. 90+ is the target.
 */

export interface SeoInput {
  /** Main search phrase, e.g. "tempo traveller for wedding in bangalore". */
  keyword: string;
  /** The page heading / post title shown at the top of the page. */
  heading: string;
  /** What Google shows as the link: the search title, or the heading when that is empty. */
  seoTitle: string;
  /** What Google shows under the link. */
  description: string;
  slug: string;
  /** Opening line shown above the content (SEO pages). */
  intro?: string;
  /** All written content: main body plus any text blocks. */
  html: string;
  image: string;
  faqs: { question: string; answer: string }[];
  /** Words needed for full marks on length (blog posts need more than landing pages). */
  minWords: number;
}

export interface SeoCheck { id: string; label: string; ok: boolean; points: number; max: number; tip: string }
export interface SeoResult { score: number; checks: SeoCheck[]; words: number }

export const SEO_TARGET = 90;

const STOP = new Set(["a", "an", "and", "the", "in", "on", "at", "to", "for", "from", "of", "by", "with", "or", "is", "are", "your", "our", "near", "me", "best"]);
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const stem = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const significant = (s: string) => norm(s).split(" ").filter((w) => w && !STOP.has(w)).map(stem);

/** True when every meaningful word of the phrase appears in the text (any order, plurals allowed). */
export function hasPhrase(text: string, phrase: string) {
  const want = significant(phrase);
  if (!want.length) return false;
  const have = new Set(significant(text));
  return want.every((w) => have.has(w));
}

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Plain text of the first paragraph, cut to `max` characters (what Google shows when there is no description). */
export function leadText(html: string, max = 160) {
  const first = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "";
  const text = htmlToText(first);
  return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

const countWords = (text: string) => (text ? text.split(/\s+/).filter(Boolean).length : 0);
const blocks = (html: string) => [...html.matchAll(/<(p|li|h2|h3|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => htmlToText(m[2]!));

function check(id: string, label: string, ok: boolean, max: number, tip: string, partial = 0): SeoCheck {
  return { id, label, ok, points: ok ? max : partial, max, tip };
}

export function scoreSeo(i: SeoInput): SeoResult {
  const kw = i.keyword.trim();
  const body = htmlToText(i.html);
  const faqText = i.faqs.map((f) => `${f.question} ${f.answer}`).join(" ");
  const words = countWords([i.intro ?? "", body, faqText].join(" ").trim());
  const firstPara = i.intro?.trim() || blocks(i.html).find((b) => b.length > 0) || "";
  const mentions = kw ? [i.intro ?? "", ...blocks(i.html)].filter((b) => b && hasPhrase(b, kw)).length : 0;
  const headings = (i.html.match(/<h[23][\s>]/gi) ?? []).length;
  const links = (i.html.match(/<a\s[^>]*href="(\/(?!\/)|https?:\/\/(www\.)?ttbooking\.in)/gi) ?? []).length;
  const imgs = [...i.html.matchAll(/<img\s[^>]*>/gi)].map((m) => /\balt="[^"]*\S[^"]*"/i.test(m[0]));
  const t = i.seoTitle.trim().length;
  const d = i.description.trim().length;
  const faqs = i.faqs.filter((f) => f.question.trim() && f.answer.trim()).length;
  const need = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const checks: SeoCheck[] = [
    check("keyword", "Main search phrase set", Boolean(kw), 6, "Add the phrase people type into Google, e.g. “tempo traveller for wedding in bangalore”."),
    check("kw-heading", "Search phrase in the heading", Boolean(kw) && hasPhrase(i.heading, kw), 10, "Use the words of the search phrase in the heading."),
    check("kw-title", "Search phrase in the search title", Boolean(kw) && hasPhrase(i.seoTitle, kw), 10, "Put the search phrase in the search title, near the start."),
    check("kw-description", "Search phrase in the description", Boolean(kw) && hasPhrase(i.description, kw), 8, "Mention the search phrase in the description."),
    check("kw-url", "Search phrase in the web address", Boolean(kw) && hasPhrase(i.slug.replace(/[/-]+/g, " "), kw), 6, "Use the main words of the search phrase in the web address."),
    check("kw-first", "Search phrase in the first paragraph", Boolean(kw) && hasPhrase(firstPara, kw), 8, "Mention the search phrase in the opening paragraph."),
    check("kw-repeat", "Search phrase used in the content", mentions >= 2, 6, `Use the search phrase in at least 2 paragraphs. Now: ${mentions}.`, mentions === 1 ? 3 : 0),
    check("title-length", "Search title length", t >= 30 && t <= 60, 8,
      t === 0 ? "Add a search title of 30 to 60 characters." : t < 30 ? `Make the search title longer: ${t} of 30 to 60 characters.` : `Shorten the search title: ${t} of 30 to 60 characters, so Google shows all of it.`,
      (t >= 15 && t < 30) || (t > 60 && t <= 70) ? 4 : 0),
    check("description-length", "Description length", d >= 120 && d <= 160, 8,
      d === 0 ? "Add a description of 120 to 160 characters." : d < 120 ? `Make the description longer: ${d} of 120 to 160 characters.` : `Shorten the description: ${d} of 120 to 160 characters.`,
      (d >= 70 && d < 120) || (d > 160 && d <= 170) ? 4 : 0),
    check("length", "Enough words", words >= i.minWords, 10, `Write at least ${i.minWords} words (FAQs count). Now: ${words}.`, words >= i.minWords / 2 ? 5 : 0),
    check("headings", "Content split with headings", headings >= 2, 6, `Add at least 2 Headings or Subheadings to the content. Now: ${headings}.`, headings === 1 ? 3 : 0),
    check("image", "Main image added", Boolean(i.image.trim()), 4, "Add a main image (thumbnail). It shows in Google, WhatsApp and social shares."),
    check("alt", "Every picture has a description", imgs.every(Boolean), 2, "Open each picture in the content and fill in what it shows."),
    check("links", "Links to other pages on the site", links >= 2, 4, `Link to at least 2 of your own pages, e.g. a vehicle or service. Now: ${need(links, "link")}.`, links === 1 ? 2 : 0),
    check("faqs", "At least 3 FAQs", faqs >= 3, 4, `Add at least 3 questions and answers. Now: ${faqs}.`, faqs >= 1 ? 2 : 0),
  ];
  return { score: checks.reduce((s, c) => s + c.points, 0), checks, words };
}

/** Text colour and label for a score. */
export function scoreTone(score: number) {
  return score >= SEO_TARGET ? { tone: "green" as const, label: "Great" } : score >= 70 ? { tone: "amber" as const, label: "Almost there" } : { tone: "red" as const, label: "Needs work" };
}

const esc = (x: unknown) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const items = (x: unknown) => (Array.isArray(x) ? (x as Record<string, unknown>[]) : []);

/** Shown blocks as rough HTML for the SEO score: block headings, text, links and photos as visitors see them. */
export function blocksToHtml(blocks: { kind: string; heading: string | null; is_enabled: boolean; data: Record<string, unknown> | null }[]) {
  return blocks.filter((b) => b.is_enabled).map((b) => {
    const d = b.data ?? {};
    const head = b.heading ? `<h2>${esc(b.heading)}</h2>` : "";
    switch (b.kind) {
      case "rich_text": return head + (typeof d.html === "string" ? d.html : "");
      case "internal_links": return head + items(d.links).map((l) => `<p><a href="${esc(l.href)}">${esc(l.label)}</a></p>`).join("");
      case "cta": return `<p>${esc(d.title)} ${esc(d.body)}</p>${typeof d.href === "string" ? `<p><a href="${esc(d.href)}">${esc(d.label)}</a></p>` : ""}`;
      case "gallery": return head + items(d.images).map((i) => `<img src="${esc(i.url)}" alt="${esc(i.alt)}">`).join("");
      case "attractions": return head + items(d.items).map((i) => `<p>${esc(i.name)} ${esc(i.description)}</p>${i.image ? `<img src="${esc(i.image)}" alt="${esc(i.name)}">` : ""}`).join("");
      case "itinerary": return head + items(d.stops).map((i) => `<p>${esc(i.title)} ${esc(i.description)}</p>`).join("");
      case "benefits": return head + items(d.items).map((i) => `<p>${esc(i.title)} ${esc(i.body)}</p>`).join("");
      case "comparison": return head + (Array.isArray(d.rows) ? (d.rows as unknown[][]).map((r) => `<p>${r.map(esc).join(" ")}</p>`).join("") : "");
      default: return head;
    }
  }).join("");
}
