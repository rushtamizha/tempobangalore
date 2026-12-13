import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { BRAND_BYLINE } from "@/lib/brand";
import { longestWord, textWidth, wrapLines, type Weight } from "./metrics";
import { tidyView } from "./tidy";
import type { DocLine, DocParty, DocView, Pair } from "./types";

type Style = Styles[string];

// A plain business letterhead in the website's colours: a white page, ink and grey text, hairlines instead of boxes,
// and one brand blue. The blue marks the rule under the letterhead, the table header rows and the total.
const C = {
  ink: "#0b1220", // title, names, headings and totals
  text: "#1f2937", // values and body text
  muted: "#4b5563", // labels, captions and table headers
  rule: "#c9d1dc", // under section headings, under each table, above the footer
  line: "#e2e7ee", // between table rows
  tint: "#eff6ff", // brand-50: table header rows
  totalTint: "#dbeafe", // brand-100: the total
  totalInk: "#1e3a8a", // brand-900: text on the total
  brand: "#2563eb", // brand-600: the letterhead rule and the wordmark
  logo: "#1877f2",
};
const BODY = "Space Grotesk";
const DISPLAY = "Bricolage Grotesque";

// One type scale (pt) and four weights: regular for values and text, medium for labels, semibold for headings, names
// and totals, bold only for the wordmark (the site logo's weight).
const T = { small: 8, body: 9, heading: 10, amount: 13, logo: 18, title: 20 };
const W = { regular: 400, medium: 500, semibold: 600, bold: 700 } as const;
const LEADING = 1.45;
// Every line in the body is one leading tall: smaller text inherits the body's line height as a fixed value.
const LINE = T.body * LEADING;

// Spacing (pt): 16 between sections, 24 between the two columns, 8 inside table cells and the total, with room
// between rows so a customer can read every line without it crowding the next.
const GAP = 16;
const GUTTER = 24;
const CELL_X = 8;
const PAD_X = 36;
const PAGE_TOP = 32;
const FOOTER_BOTTOM = 18;
const FOOTER_H = 32;
const PAGE_W = 595.28; // A4
const CONTENT_W = PAGE_W - 2 * PAD_X;
// Every labelled detail sits on one grid: two columns, each a label column and then the value.
const COL_W = (CONTENT_W - GUTTER) / 2;
const LABEL = { gap: 10, min: 72, max: 120 };
const ROW_W = CONTENT_W - 2 * CELL_X; // room for text inside a table row
const THEAD_H = Math.ceil(2 * 5 + LINE); // table header row: 5 + one line + 5
// The total's label and amount share a baseline. react-pdf puts the baseline at the top of the line plus the font's
// ascent (0.984 em in Space Grotesk), so the amount, set larger, is lifted by the difference in what's left below.
const ASCENT = 0.984;
const AMOUNT_LH = 1.2;
const AMOUNT_LIFT = (LINE - ASCENT * T.body) - (T.amount * AMOUNT_LH - ASCENT * T.amount);

const NBSP = " ";
const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** ₹ 1,23,456.00, and − ₹ 500.00 for refunds, matching the minus the totals use for discounts and credits. */
const inr = (n: number) => (n < 0 ? `−${NBSP}₹${NBSP}${money(-n)}` : `₹${NBSP}${money(n)}`);

/**
 * react-pdf breaks lines at any ordinary space. Glue the ones that must not break: inside phone numbers and
 * references (digit space digit), inside vehicle numbers (KA 01 AB 1234), and after ₹, − and +.
 */
const keep = (t: string) => t
  .replace(/(?<=\d) (?=\d)/g, NBSP)
  .replace(/\b([A-Z]{2}) (\d{1,2}) ([A-Z]{1,3}) (\d{1,4})\b/g, (_m, a, b, c, d) => [a, b, c, d].join(NBSP))
  .replace(/([₹−+]) (?=[\d₹])/g, `$1${NBSP}`);

/** A smaller size only when one word (an email, a document number) is wider than its box and can't wrap. */
function fit(text: string, width: number, size: number = T.body, weight: Weight = W.regular): Style | undefined {
  const widest = longestWord(text, size, weight);
  return widest > width ? { fontSize: Math.max(6, Math.floor((size * width * 10) / widest) / 10) } : undefined;
}

/**
 * A value that is one long word (an email address or a link) and too wide for its box even set a little smaller goes
 * on two lines, split after the "@", or after "." "/" "-" when that's not enough: react-pdf can only break a word by
 * printing a hyphen.
 */
function breakWord(text: string, width: number, weight: Weight): string[] {
  const fits = (t: string) => textWidth(t, T.body * 0.85, weight) <= width;
  if (/\s/.test(text) || fits(text)) return [text];
  const atSign = text.split(/(?<=@)/);
  if (atSign.length > 1 && atSign.every(fits)) return atSign;
  const lines: string[] = [];
  let line = "";
  for (const chunk of text.split(/(?<=[@./_-])/)) {
    if (line && textWidth(line + chunk, T.body, weight) > width) {
      lines.push(line);
      line = chunk;
    } else line += chunk;
  }
  return line ? [...lines, line] : lines;
}

/** "Ravi · +91 90000 11111" stays one value unless a wrap would leave the "·" at the end or start of a line. */
function parts(text: string, width: number, weight: Weight = W.regular): string[] {
  if (!text.includes(" · ")) return [text];
  const lines = wrapLines(text, width, T.body, weight);
  return lines.some((l) => l.startsWith("·") || l.endsWith("·")) ? text.split(" · ") : [text];
}
/**
 * One line, or two of about equal length when the text is too long for one, so the amount in words never ends with
 * "Only" alone on a line.
 */
function balanced(text: string, width: number, size: number): string[] {
  if (textWidth(text, size) <= width) return [text];
  const words = text.split(" ");
  let split = 0;
  let best = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const a = textWidth(words.slice(0, i).join(" "), size);
    const b = textWidth(words.slice(i).join(" "), size);
    if (a <= width && b <= width && Math.abs(a - b) < best) {
      best = Math.abs(a - b);
      split = i;
    }
  }
  return split ? [words.slice(0, split).join(" "), words.slice(split).join(" ")] : wrapLines(text, width, size);
}
/** "TAX INVOICE" → "Tax invoice": titles arrive in capitals from the document model. */
const sentenceCase = (t: string) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);

// Line spacing lives on the body wrapper, not the page: react-pdf misplaces the fixed footer's page-number text
// when it inherits a line height. A unitless lineHeight is multiplied by the same element's fontSize (18 when that
// element sets none), so the wrapper sets both. ss01 is the Space Grotesk alternate set the website uses.
const s = StyleSheet.create({
  page: {
    paddingTop: PAGE_TOP, paddingBottom: FOOTER_BOTTOM + FOOTER_H + 12, paddingHorizontal: PAD_X,
    fontFamily: BODY, fontSize: T.body, fontWeight: W.regular, color: C.text, fontFeatureSettings: ["ss01"],
  },
  // The body fills the page, so the terms and signature can sit at its foot (see `push`).
  body: { flexGrow: 1, fontSize: T.body, lineHeight: LEADING },
  push: { flexGrow: 1 },
  block: { marginBottom: GAP },
  // Figures in columns: tabular digits so amounts line up
  num: { fontFeatureSettings: ["ss01", "tnum"] },
  label: { fontWeight: W.medium, color: C.muted },
  value: { color: C.text },
  strong: { fontWeight: W.semibold, color: C.ink },

  // Letterhead: logo and wordmark on the left, the document title on the right, a thin brand rule under both
  letterhead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { flexDirection: "row", alignItems: "center", flexShrink: 1, marginRight: GUTTER },
  logoBox: { width: 34, height: 34, flexShrink: 0, borderRadius: 8, backgroundColor: C.logo, overflow: "hidden", marginRight: 10 },
  // The logo file is a presentation square (mark + caption); zoom in so only the mark shows, as the site header does.
  logoImg: { position: "absolute", top: -15.3, left: -15.3, width: 64.6, height: 64.6 },
  brandText: { flexShrink: 1 },
  wordmark: { fontFamily: DISPLAY, fontSize: T.logo, lineHeight: 1.15, fontWeight: W.bold, color: C.ink },
  // "by Olyezy" and the tagline share the line under the name.
  byline: { fontSize: T.small, color: C.muted, marginTop: 2 },
  bylineName: { fontWeight: W.medium, color: C.text },
  titleBlock: { alignItems: "flex-end", maxWidth: 260, flexShrink: 0, marginLeft: 12 },
  title: { fontFamily: DISPLAY, fontSize: T.title, lineHeight: 1.1, fontWeight: W.semibold, color: C.ink, textAlign: "right" },
  subtitle: { fontSize: T.small, color: C.muted, marginTop: 3, textAlign: "right" },
  letterRule: { height: 1.25, backgroundColor: C.brand, marginTop: 12, marginBottom: 14 },

  // The grid: two columns, each a label column (as wide as the document's longest label) and the value
  columns: { flexDirection: "row" },
  col: { width: COL_W },
  colNext: { marginLeft: GUTTER },
  field: { flexDirection: "row", paddingVertical: 1.25 },
  fieldLabel: { flexShrink: 0, paddingRight: LABEL.gap, fontWeight: W.medium, color: C.muted },
  fieldValue: { flex: 1 },
  gridRule: { borderTopWidth: 0.75, borderTopColor: C.line, marginVertical: 5 },

  // Section headings: ink text on a hairline. A table's tinted header row sits straight on the line.
  heading: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    borderBottomWidth: 0.75, borderBottomColor: C.rule, paddingBottom: 3, marginBottom: 6,
  },
  headingFlush: { marginBottom: 0 },
  headingText: { fontSize: T.heading, fontWeight: W.semibold, color: C.ink },

  // Tables: a light-blue header row that repeats on every page the table runs onto, then rows on hairlines
  thead: { flexDirection: "row", backgroundColor: C.tint, paddingVertical: 5, paddingHorizontal: CELL_X, fontSize: T.small, fontWeight: W.medium, color: C.text },
  tr: { flexDirection: "row", paddingVertical: 6, paddingHorizontal: CELL_X, borderBottomWidth: 0.75, borderBottomColor: C.line },
  trLast: { borderBottomColor: C.rule },
  // Column widths are measured per document (fareColumns, paymentColumns) so the longest figure always fits.
  colNo: { width: 20, color: C.muted },
  colDesc: { flex: 1, paddingRight: 8 },
  colFigure: { textAlign: "right" },
  colText: { paddingRight: 8 },
  lineDetail: { fontSize: T.small, color: C.muted },

  // Money row: payment summary (or notes) in the left column, totals and the total in the right column. The totals
  // text and the total share the table's cell inset, so every amount lines up under the Amount column.
  money: { flexDirection: "row" },
  moneyAfterTable: { marginTop: 12 },
  moneyLeft: { width: COL_W, marginRight: GUTTER },
  moneyRight: { width: COL_W },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.25, paddingHorizontal: CELL_X },
  total: {
    flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between",
    backgroundColor: C.totalTint, paddingVertical: 8, paddingHorizontal: CELL_X,
  },
  totalAfterRows: { marginTop: 6 },
  totalLabel: { fontWeight: W.semibold, color: C.totalInk },
  totalAmount: {
    fontSize: T.amount, lineHeight: AMOUNT_LH, fontWeight: W.semibold, color: C.totalInk,
    fontFeatureSettings: ["ss01", "tnum"], marginBottom: AMOUNT_LIFT,
  },
  words: { marginTop: 5, paddingHorizontal: CELL_X, fontSize: T.small, color: C.muted, textAlign: "right" },
  wordsNext: { marginTop: 0 },
  payRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.25 },
  payTotal: { borderTopWidth: 0.75, borderTopColor: C.rule, marginTop: 4, paddingTop: 5 },
  status: { fontSize: T.small, lineHeight: 1.2, fontWeight: W.medium, paddingVertical: 1, paddingHorizontal: 5, borderRadius: 2 },
  noteLine: { marginBottom: 3 },

  // Terms and signatory
  terms: { flexDirection: "row" },
  termsCol: { flex: 1 },
  termRow: { flexDirection: "row", marginBottom: 2.5 },
  termNo: { width: 14, fontSize: T.small, color: C.muted },
  termText: { flex: 1, fontSize: T.small, color: C.text },
  declaration: { fontSize: T.small, color: C.muted, marginTop: 10 },
  sign: { width: 180, marginLeft: GUTTER, alignItems: "flex-end", justifyContent: "flex-end" },
  signFor: { fontWeight: W.semibold, color: C.ink, textAlign: "right" },
  signSpace: { height: 30 },
  signLine: { width: 160, height: 0.75, backgroundColor: C.ink, marginBottom: 4 },
  signName: { fontSize: T.small, color: C.muted, textAlign: "right" },

  // Footer on every page: a hairline, then two rows. Each row uses one type size on both sides so the texts share a
  // baseline.
  footer: {
    position: "absolute", left: PAD_X, right: PAD_X, bottom: FOOTER_BOTTOM, height: FOOTER_H,
    borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 7,
  },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  footerRowNext: { marginTop: 3 },
  thanks: { fontSize: T.small, fontWeight: W.semibold, color: C.ink },
  footerDoc: { fontSize: T.small, color: C.muted },
  contacts: { flexDirection: "row", columnGap: 16 },
  contact: { fontSize: T.small, color: C.text },
  contactLabel: { fontWeight: W.medium, color: C.muted },
  pageNo: { fontSize: T.small, color: C.muted, fontFeatureSettings: ["ss01", "tnum"] },

  watermark: {
    position: "absolute", top: 350, left: 0, right: 0, textAlign: "center", fontFamily: DISPLAY, fontSize: 92, fontWeight: W.semibold,
    color: C.brand, opacity: 0.07, transform: "rotate(-28deg)",
  },
});

const STATUS_STYLE = {
  Paid: { backgroundColor: "#ecfdf5", color: "#047857" },
  "Partially paid": { backgroundColor: "#fffbeb", color: "#b45309" },
  Unpaid: { backgroundColor: "#fef2f2", color: "#b91c1c" },
  Refunded: { backgroundColor: "#f3f4f6", color: C.muted },
};

/**
 * A section heading. `keepWith` is how much of what follows must fit under it on the same page; otherwise the
 * heading moves to the next page with its section.
 */
function Heading({ children, right, flush, keepWith }: { children: string; right?: ReactNode; flush?: boolean; keepWith?: number }) {
  return (
    <View style={flush ? [s.heading, s.headingFlush] : s.heading} {...(keepWith ? { minPresenceAhead: keepWith } : {})}>
      <Text style={s.headingText}>{children}</Text>
      {right}
    </View>
  );
}

/** The label column is as wide as the document's longest label, so every value on the page starts on the same line. */
function labelWidth(v: DocView) {
  const pairs = [...v.meta, ...v.reference, ...v.supplier.rows, ...(v.customer?.rows ?? []), ...v.trip.pairs, ...v.vehicle, ...(v.payment?.instructions ?? [])];
  const widest = Math.max(0, ...pairs.map(([k]) => textWidth(k, T.body, W.medium)));
  return Math.min(LABEL.max, Math.max(LABEL.min, Math.ceil(widest) + LABEL.gap));
}

/** One labelled detail: the label in the label column, the value beside it (an address keeps its line breaks). */
function Field({ pair: [k, val], labelW, strong }: { pair: Pair; labelW: number; strong?: boolean }) {
  const valueW = COL_W - labelW;
  const weight = strong ? W.semibold : W.regular;
  const lines = val.split("\n").map((l) => keep(l.trim())).filter(Boolean)
    .flatMap((l) => parts(l, valueW, weight)).flatMap((l) => breakWord(l, valueW, weight));
  return (
    <View style={s.field} wrap={false}>
      <Text style={[s.fieldLabel, { width: labelW }]}>{k}</Text>
      <View style={s.fieldValue}>
        {lines.map((l, i) => <Text key={i} style={[strong ? s.strong : s.value, fit(l, valueW, T.body, weight) ?? {}]}>{l}</Text>)}
      </View>
    </View>
  );
}

function Fields({ pairs, labelW, strongFirst }: { pairs: Pair[]; labelW: number; strongFirst?: boolean }) {
  return <>{pairs.map((p, i) => <Field key={i} pair={p} labelW={labelW} strong={strongFirst && i === 0} />)}</>;
}

/** Two columns of the grid side by side, each with its own rows. */
function TwoColumns({ left, right, style }: { left: ReactNode; right?: ReactNode; style?: Style }) {
  return (
    <View style={style ? [s.columns, style] : s.columns} wrap={false}>
      <View style={s.col}>{left}</View>
      {right ? <View style={[s.col, s.colNext]}>{right}</View> : null}
    </View>
  );
}

/** Details two to a row on the grid, left then right, so pairs that belong together (pickup and drop) sit side by side. */
function Grid({ pairs, labelW }: { pairs: Pair[]; labelW: number }) {
  const rows: Pair[][] = [];
  for (let i = 0; i < pairs.length; i += 2) rows.push(pairs.slice(i, i + 2));
  return (
    <>
      {rows.map((row, r) => (
        <View key={r} style={s.columns} wrap={false}>
          {row.map((p, c) => <View key={c} style={c ? [s.col, s.colNext] : s.col}><Field pair={p} labelW={labelW} /></View>)}
        </View>
      ))}
    </>
  );
}

/** Document number and dates on the left, booking references on the right (or the details split over both). */
function Details({ v, labelW }: { v: DocView; labelW: number }) {
  const split = v.reference.length ? v.meta.length : Math.ceil(v.meta.length / 2);
  const right = v.reference.length ? v.reference : v.meta.slice(split);
  return (
    <TwoColumns
      style={s.block}
      left={<Fields pairs={v.meta.slice(0, split)} labelW={labelW} strongFirst />}
      right={right.length ? <Fields pairs={right} labelW={labelW} /> : undefined}
    />
  );
}

/** From and Bill to: one labelled row per detail, the main name in bold. */
function Party({ p, labelW }: { p: DocParty; labelW: number }) {
  return (
    <>
      <Heading>{p.heading}</Heading>
      <Fields pairs={p.rows} labelW={labelW} strongFirst />
    </>
  );
}

type FareColumns = { qty: number; rate: number; amount: number; desc: number };

/** Figure columns as wide as their widest figure (at least the usual width), the description takes the rest. */
function fareColumns(v: DocView): FareColumns {
  const widest = (texts: string[], min: number) => Math.max(min, Math.ceil(Math.max(0, ...texts.map((t) => textWidth(t, T.body, W.regular, true))) + 12));
  const qty = v.showQty ? widest(v.lines.map((l) => (l.qty != null ? l.qty.toLocaleString("en-IN") : "")), 44) : 0;
  const rate = v.showQty ? widest(v.lines.map((l) => (l.rate != null ? inr(l.rate) : "")), 76) : 0;
  const amount = widest(v.lines.map((l) => inr(l.amount)), 88);
  return { qty, rate, amount, desc: ROW_W - 20 - 8 - qty - rate - amount };
}

/** How tall a fare row prints, so a heading is never left at the foot of a page without the first row. */
function rowHeight(line: DocLine, cols: FareColumns) {
  const lines = (text: string, size: number) => Math.max(1, Math.ceil((textWidth(text, size) * 1.1) / cols.desc));
  return 12.75 + (lines(line.label, T.body) + (line.detail ? lines(line.detail, T.small) : 0)) * LINE;
}

function LineRow({ line, i, last, cols }: { line: DocLine; i: number; last: boolean; cols: FareColumns }) {
  const label = keep(line.label);
  const detail = line.detail ? keep(line.detail) : "";
  return (
    <View style={last ? [s.tr, s.trLast] : s.tr} wrap={false}>
      <Text style={[s.colNo, s.num]}>{i + 1}</Text>
      <View style={s.colDesc}>
        <Text style={fit(label, cols.desc)}>{label}</Text>
        {detail ? <Text style={[s.lineDetail, fit(detail, cols.desc, T.small) ?? {}]}>{detail}</Text> : null}
      </View>
      {cols.qty > 0 && <Text style={[s.colFigure, s.num, { width: cols.qty }]}>{line.qty != null ? line.qty.toLocaleString("en-IN") : ""}</Text>}
      {cols.rate > 0 && <Text style={[s.colFigure, s.num, { width: cols.rate }]}>{line.rate != null ? inr(line.rate) : ""}</Text>}
      <Text style={[s.colFigure, s.num, { width: cols.amount }]}>{inr(line.amount)}</Text>
    </View>
  );
}

function PaymentSummary({ p }: { p: NonNullable<DocView["payment"]> }) {
  const last = p.summary.length - 1;
  return (
    <>
      <Heading right={p.status ? <Text style={[s.status, STATUS_STYLE[p.status]]}>{p.status}</Text> : undefined}>Payment summary</Heading>
      {p.summary.map(([k, val], i) => (
        <View key={k} style={i === last ? [s.payRow, s.payTotal] : s.payRow}>
          <Text style={i === last ? s.strong : s.label}>{k}</Text>
          <Text style={i === last ? [s.num, s.strong] : [s.num, s.value]}>{keep(val)}</Text>
        </View>
      ))}
    </>
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <>
      <Heading>Notes</Heading>
      {notes.map((n, i) => <Text key={i} style={i < notes.length - 1 ? s.noteLine : {}}>{n}</Text>)}
    </>
  );
}

/**
 * A document with no terms and no signature (a statement) keeps its declarations as a footnote under the total in
 * words, where the payment summary beside it leaves room, instead of a block of its own that could end up alone on a
 * new page.
 */
const footnoteBesideTotal = (v: DocView) => !v.terms.length && !v.signatory && !!v.totals;

/**
 * Asks react-pdf to keep a block on the same page as everything after it, up to the end of the last block: when the
 * two don't fit together, the block moves to the next page with them. Only for a block that never splits and has
 * blocks after it at the same level (without those, react-pdf would always move it).
 */
const KEEP_NEXT = { minPresenceAhead: 10_000 } as const;

/** Payment summary or notes in the left column, totals and the total in the right column. */
function MoneyRow({ v, notesBeside, style }: { v: DocView; notesBeside: boolean; style?: Style }) {
  return (
    <View style={style ? [s.money, style] : s.money}>
      <View style={s.moneyLeft}>
        {v.payment ? <PaymentSummary p={v.payment} /> : notesBeside ? <Notes notes={v.notes} /> : null}
      </View>
      {v.totals && (
        <View style={s.moneyRight}>
          {v.totals.rows.map(([k, val]) => (
            <View key={k} style={s.totalsRow}>
              <Text style={s.label}>{k}</Text>
              <Text style={[s.num, s.value]}>{keep(val)}</Text>
            </View>
          ))}
          <View style={v.totals.rows.length ? [s.total, s.totalAfterRows] : s.total}>
            <Text style={s.totalLabel}>{v.totals.totalLabel}</Text>
            <Text style={s.totalAmount}>{inr(v.totals.total)}</Text>
          </View>
          {balanced(v.totals.words, COL_W - 2 * CELL_X, T.small).map((l, i) => <Text key={i} style={i ? [s.words, s.wordsNext] : s.words}>{l}</Text>)}
          {footnoteBesideTotal(v) && v.declarations.map((d, i) => <Text key={i} style={s.words}>{d}</Text>)}
        </View>
      )}
    </View>
  );
}

/**
 * Fare breakup with the totals. The header row repeats on every page the table runs onto, and the last row always
 * prints on the same page as the totals. Only called with at least one row.
 */
function FareTable({ v, notesBeside }: { v: DocView; notesBeside: boolean }) {
  const first = v.lines[0]!;
  const final = v.lines[v.lines.length - 1]!;
  const title = v.type === "receipt" ? "Payment" : v.type === "statement" ? "Bookings" : "Fare breakup";
  const cols = fareColumns(v);
  const head = (fixed: boolean) => (
    <View style={s.thead} fixed={fixed}>
      <Text style={s.colNo}>#</Text>
      <Text style={s.colDesc}>Description</Text>
      {cols.qty > 0 && <Text style={[s.colFigure, { width: cols.qty }]}>Qty</Text>}
      {cols.rate > 0 && <Text style={[s.colFigure, { width: cols.rate }]}>Rate</Text>}
      <Text style={[s.colFigure, { width: cols.amount }]}>Amount</Text>
    </View>
  );
  const last = v.lines.length - 1;
  const totals = v.totals || v.payment ? <MoneyRow v={v} notesBeside={notesBeside} style={s.moneyAfterTable} /> : null;
  // One row: heading, table and totals move as one piece.
  if (last === 0) {
    return (
      <View style={s.block} wrap={false}>
        <Heading flush>{title}</Heading>
        {head(false)}
        <LineRow line={first} i={0} last cols={cols} />
        {totals}
      </View>
    );
  }
  return (
    <>
      <Heading flush keepWith={THEAD_H + rowHeight(first, cols)}>{title}</Heading>
      <View style={s.block}>
        {head(true)}
        {v.lines.slice(0, last).map((l, i) => <LineRow key={i} line={l} i={i} last={false} cols={cols} />)}
        <View wrap={false}>
          <LineRow line={final} i={last} last cols={cols} />
          {totals}
        </View>
      </View>
    </>
  );
}

type PaymentRows = NonNullable<DocView["payment"]>["rows"];

/**
 * Text columns as wide as their longest entry (at least the usual width), the reference takes the rest. A statement
 * covers several bookings, so its rows carry the booking ID and get a Booking column.
 */
function paymentColumns(rows: PaymentRows) {
  const widest = (texts: string[], min: number, tabular = false) =>
    Math.max(min, Math.ceil(Math.max(0, ...texts.map((t) => textWidth(keep(t), T.body, W.regular, tabular))) + 12));
  const date = widest(rows.map((r) => r.date), 74);
  const booking = rows.some((r) => r.booking) ? widest(rows.map((r) => r.booking ?? ""), 84) : 0;
  const mode = widest(rows.map((r) => r.mode), booking ? 66 : 84);
  const receipt = widest(rows.map((r) => r.receipt), 100);
  const amount = widest(rows.map((r) => inr(r.amount)), 88, true);
  return { date, booking, mode, receipt, amount, reference: ROW_W - date - booking - mode - receipt - amount };
}

/**
 * Payments received against the document (on a statement, against every booking), with the same repeating header
 * row as the fare table.
 */
function PaymentTable({ rows, keepNext }: { rows: PaymentRows; keepNext: boolean }) {
  const cols = paymentColumns(rows);
  const head = (fixed: boolean) => (
    <View style={s.thead} fixed={fixed}>
      <Text style={[s.colText, { width: cols.date }]}>Date</Text>
      {cols.booking > 0 && <Text style={[s.colText, { width: cols.booking }]}>Booking</Text>}
      <Text style={[s.colText, { width: cols.mode }]}>Mode</Text>
      <Text style={[s.colText, { width: cols.reference }]}>Reference</Text>
      <Text style={[s.colText, { width: cols.receipt }]}>Receipt</Text>
      <Text style={[s.colFigure, { width: cols.amount }]}>Amount</Text>
    </View>
  );
  const body = rows.map((r, i) => {
    const reference = keep(r.reference);
    return (
      <View key={i} style={i === rows.length - 1 ? [s.tr, s.trLast] : s.tr} wrap={false}>
        <Text style={[s.colText, { width: cols.date }]}>{keep(r.date)}</Text>
        {cols.booking > 0 && <Text style={[s.colText, { width: cols.booking }]}>{r.booking ?? ""}</Text>}
        <Text style={[s.colText, { width: cols.mode }]}>{r.mode}</Text>
        <Text style={[s.colText, { width: cols.reference }, fit(reference, cols.reference - 8) ?? {}]}>{reference}</Text>
        <Text style={[s.colText, { width: cols.receipt }]}>{keep(r.receipt)}</Text>
        <Text style={[s.colFigure, s.num, { width: cols.amount }]}>{inr(r.amount)}</Text>
      </View>
    );
  });
  if (rows.length === 1) {
    return (
      <View style={s.block} wrap={false} {...(keepNext ? KEEP_NEXT : {})}>
        <Heading flush>Payment details</Heading>
        {head(false)}
        {body}
      </View>
    );
  }
  return (
    <>
      <Heading flush keepWith={THEAD_H + 2 * 26}>Payment details</Heading>
      <View style={s.block}>
        {head(true)}
        {body}
      </View>
    </>
  );
}

/** "TTBooking.in" → TT, Booking, .in: the middle word takes the brand blue, as in the site header. */
function Wordmark({ name }: { name: string }) {
  const m = /^([A-Z]+)([A-Z][a-z]+)(\..+)?$/.exec(name);
  if (m) return <Text style={s.wordmark}>{m[1]}<Text style={{ color: C.brand }}>{m[2]}</Text>{m[3] ?? ""}</Text>;
  const [head, domain] = brandParts(name);
  return <Text style={s.wordmark}>{head}<Text style={{ color: C.brand }}>{domain}</Text></Text>;
}

/** The footer's contact details, each with its label: phone first, then email, then the website. */
const CONTACT_ORDER = ["Phone", "Email", "Website"];
function contactPairs(list: string[]): Pair[] {
  const kind = (c: string) => (c.includes("@") ? "Email" : /^[+\d(]/.test(c) ? "Phone" : "Website");
  return list.map((c): Pair => [kind(c), c]).sort((a, b) => CONTACT_ORDER.indexOf(a[0]) - CONTACT_ORDER.indexOf(b[0]));
}

/**
 * The master A4 document: invoices, notes, quotations, receipts, vouchers and statements all print through this.
 * With `anchorSignOff` the terms and signature sit at the foot of the last page. `renderPdf` uses that for one-page
 * documents and renders longer ones without it, so their last page has no gap in the middle.
 */
export function DocumentPdf({ view, anchorSignOff = true }: { view: DocView; anchorSignOff?: boolean }) {
  const v = tidyView(view);
  const title = sentenceCase(v.title);
  const docName = v.number === "Draft" ? `Draft ${title.toLowerCase()}` : `${title} ${v.number}`;
  const labelW = labelWidth(v);
  const tripPairs = v.trip.pairs;
  const hasGrid = tripPairs.length > 0 || v.vehicle.length > 0;
  // Without a payment summary the left column beside the totals is free, so short notes go there.
  const notesBeside = !v.payment && !!v.totals && v.notes.length > 0;
  const signOff = !footnoteBesideTotal(v) && (v.terms.length > 0 || v.declarations.length > 0 || !!v.signatory);
  const howToPay = !!v.payment && v.payment.instructions.length > 0;
  const notesBelow = v.notes.length > 0 && !notesBeside;
  const payRows = v.payment?.rows.length ?? 0;
  // The block just before the terms moves to the next page with them when the two don't fit, so the last page doesn't
  // hold the terms and signature alone. The fare never moves for them: the price belongs on the first page.
  const before = !signOff ? null : notesBelow ? "notes" : howToPay ? "howToPay" : payRows > 0 ? "payments" : null;
  const withTerms = (block: typeof before) => before === block;
  return (
    <Document title={docName} author={v.supplier.name} creator={v.brand.name} producer={v.brand.name}>
      <Page size="A4" style={s.page}>
        {/* Footer on every page */}
        <View style={s.footer} fixed>
          <View style={s.footerRow}>
            <Text style={s.thanks}>{v.footer.thanks}</Text>
            <Text style={s.footerDoc}>{docName}</Text>
          </View>
          <View style={[s.footerRow, s.footerRowNext]}>
            <View style={s.contacts}>
              {contactPairs(v.footer.contact).map(([k, c]) => (
                <Text key={c} style={s.contact}><Text style={s.contactLabel}>{k}</Text>{` ${keep(c)}`}</Text>
              ))}
            </View>
            <Text style={s.pageNo} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
          </View>
        </View>

        <View style={s.body}>
          {/* Letterhead */}
          <View style={s.letterhead}>
            <View style={s.brand}>
              {v.brand.logoPath && (
                <View style={s.logoBox}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
                  <Image src={v.brand.logoPath} style={s.logoImg} />
                </View>
              )}
              <View style={s.brandText}>
                <Wordmark name={v.brand.name} />
                <Text style={s.byline}><Text style={s.bylineName}>{BRAND_BYLINE}</Text>{v.brand.tagline ? ` · ${v.brand.tagline}` : ""}</Text>
              </View>
            </View>
            <View style={s.titleBlock}>
              <Text style={s.title}>{title}</Text>
              {v.subtitle ? <Text style={s.subtitle}>{v.subtitle}</Text> : null}
            </View>
          </View>
          <View style={s.letterRule} />

          {/* Document number and dates, with the booking references beside them */}
          {v.meta.length + v.reference.length > 0 && <Details v={v} labelW={labelW} />}

          {/* Supplier and customer */}
          <TwoColumns
            style={s.block}
            left={<Party p={v.supplier} labelW={labelW} />}
            right={v.customer ? <Party p={v.customer} labelW={labelW} /> : undefined}
          />

          {/* Trip details (fields depend on the service type), then the vehicle */}
          {hasGrid && (
            <View style={s.block} wrap={false}>
              <Heading>{v.trip.heading || "Vehicle"}</Heading>
              <Grid pairs={tripPairs} labelW={labelW} />
              {tripPairs.length > 0 && v.vehicle.length > 0 && <View style={s.gridRule} />}
              <Grid pairs={v.vehicle} labelW={labelW} />
            </View>
          )}

          {/* Fare breakup, then the payment summary beside the totals and the total */}
          {v.lines.length > 0 ? (
            <FareTable v={v} notesBeside={notesBeside} />
          ) : (v.totals || v.payment) && (
            <MoneyRow v={v} notesBeside={notesBeside} style={s.block} />
          )}

          {/* Payment details */}
          {v.payment && payRows > 0 && <PaymentTable rows={v.payment.rows} keepNext={withTerms("payments")} />}
          {howToPay && v.payment && (
            <View style={s.block} wrap={false} {...(withTerms("howToPay") ? KEEP_NEXT : {})}>
              <Heading>How to pay the balance</Heading>
              <Grid pairs={v.payment.instructions} labelW={labelW} />
            </View>
          )}

          {notesBelow && (
            <View style={s.block} wrap={false} {...(withTerms("notes") ? KEEP_NEXT : {})}>
              <Notes notes={v.notes} />
            </View>
          )}

          {/* Terms beside the signatory, then the tax declarations as one footnote across the page. On a one-page
              document the space above pushes them to the foot of the page, so it doesn't end halfway down. */}
          {signOff && anchorSignOff && <View style={s.push} />}
          {signOff && (
            <View wrap={false}>
              {(v.terms.length > 0 || v.signatory) && (
                <View style={s.terms}>
                  <View style={s.termsCol}>
                    {v.terms.length > 0 && <Heading>Terms and conditions</Heading>}
                    {v.terms.map((t, i) => (
                      <View key={i} style={s.termRow}>
                        <Text style={s.termNo}>{`${i + 1}.`}</Text>
                        <Text style={s.termText}>{t}</Text>
                      </View>
                    ))}
                  </View>
                  {v.signatory && (
                    <View style={s.sign}>
                      <Text style={s.signFor}>For {v.signatory.forName}</Text>
                      <View style={s.signSpace} />
                      <View style={s.signLine} />
                      <Text style={s.signName}>{v.signatory.name ? `${v.signatory.name}, ` : ""}{v.signatory.title}</Text>
                    </View>
                  )}
                </View>
              )}
              {v.declarations.length > 0 && (
                <Text style={v.terms.length || v.signatory ? s.declaration : [s.declaration, { marginTop: 0 }]}>{v.declarations.join(" ")}</Text>
              )}
            </View>
          )}
        </View>

        {/* Drawn last so DRAFT, CANCELLED or TEST shows over everything */}
        {v.watermark && <Text style={s.watermark} fixed>{v.watermark}</Text>}
      </Page>
    </Document>
  );
}

/** "Acme.in" → ["Acme", ".in"] so the domain part can take the brand blue when the name has no inner capital. */
function brandParts(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}
