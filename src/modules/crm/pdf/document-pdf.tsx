import { Circle, Defs, Document, Image, Page, Path, RadialGradient, Stop, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { longestWord, textWidth, wrapLines, type Weight } from "./metrics";
import type { DocLine, DocParty, DocView, Pair } from "./types";

type Style = Styles[string];

// The website's palette (src/app/globals.css). Full ink is kept for what a reader looks for first: the document
// title, the party names, section headings and the total. Values and body text use a softer ink, labels and captions
// the muted grey. Brand blue marks the section icons and the total band.
const C = {
  ink: "#0b1220",
  text: "#3a4252", // values and body text: ink at about 80% on white
  muted: "#5b6474", // labels, captions and table headers
  line: "#e6eaf1",
  surface: "#f6f8fc",
  white: "#ffffff",
  brand500: "#3b82f6",
  brand600: "#2563eb",
  amber300: "#fcd34d",
  logo: "#1877f2",
  // Secondary text and icons on the ink bands: white at 68% over ink, like the site's muted text on dark. Solid,
  // because react-pdf can't stroke icons in rgba.
  onDark: "#b1b3b8",
  onAccent: "rgba(255,255,255,0.8)",
};
const BODY = "Space Grotesk";
const DISPLAY = "Bricolage Grotesque";

// One type scale (pt) and four weights: regular for values and text, medium for labels, semibold for headings,
// names and totals, bold only for the wordmark (the site logo's weight).
const T = { caption: 7.5, body: 8.5, name: 11, amount: 16, logo: 18, title: 22 };
const W = { regular: 400, medium: 500, semibold: 600, bold: 700 } as const;
const LEADING = 1.35;

// One spacing scale (pt) on a 2pt grid: 2 between lines of a group, 4 from a heading to its content, 8 × 12 inside
// cards and rows, 10 between sections, 12 between cards side by side, 36 at the page edge. Sections are spaced with
// a bottom margin, so a section that starts a new page sits on the same top margin as every other page.
const GAP = 10;
const PAD_X = 36;
const PAGE_TOP = 28; // top margin of continuation pages
const FOOTER_H = 32;
const OVERLAP = 20; // how far the document-details card reaches up into the header band
const PAGE_W = 595.28; // A4
const CONTENT_W = PAGE_W - 2 * PAD_X;
const MONEY_W = 250;
const IDS_PER_ROW = 6;
// Every line in the body is one leading tall: captions inherit the body's line height as a fixed value.
const LINE = T.body * LEADING;
const THEAD_H = Math.ceil(8 + LINE + 2); // table header row: 4 + one line + 4, and its borders
// Room for text inside each kind of box, for measuring before layout (metrics.ts)
const ROW_W = CONTENT_W - 2 - 24; // inside a table row: hairlines and 12 each side
const PARTY_W = (CONTENT_W - 12) / 2 - 2 - 24;
const GRID_LABEL_W = 100;
const GRID_VALUE_W = (CONTENT_W - 2 - 8) / 2 - 16 - GRID_LABEL_W;

// Icons: 10 beside body text, 8.5 beside captions, always 6 from the text, centred on the capitals of the first line.
// react-pdf puts the baseline at the top of the line plus the font's ascent (0.984 em in Space Grotesk), and its
// capitals are 0.7 em tall, so their centre sits 0.634 em below the top of the line whatever the line height.
const ICON = { body: 10, caption: 8.5 };
const ICON_GAP = 6;
const capCentre = (fontSize: number) => fontSize * (0.984 - 0.7 / 2);

const NBSP = "\u00a0";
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

/** "Ravi · +91 90000 11111" stays one value unless a wrap would leave the "·" at the end or start of a line. */
function parts(text: string, width: number): string[] {
  if (!text.includes(" · ")) return [text];
  const lines = wrapLines(text, width, T.body);
  return lines.some((l) => l.startsWith("·") || l.endsWith("·")) ? text.split(" · ") : [text];
}
/** "TAX INVOICE" → "Tax invoice": titles arrive in capitals from the document model. */
const sentenceCase = (t: string) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);

// Line spacing lives on the body wrapper, not the page: react-pdf misplaces the fixed footer's page-number text
// when it inherits a line height. A unitless lineHeight is multiplied by the same element's fontSize (18 when that
// element sets none), so the wrapper sets both. ss01 is the Space Grotesk alternate set the website uses.
const s = StyleSheet.create({
  page: {
    paddingTop: PAGE_TOP, paddingBottom: FOOTER_H + GAP, paddingHorizontal: PAD_X,
    fontFamily: BODY, fontSize: T.body, fontWeight: W.regular, color: C.text, fontFeatureSettings: ["ss01"],
  },
  body: { fontSize: T.body, lineHeight: LEADING },
  block: { marginBottom: GAP },
  // Figures in columns: tabular digits so amounts line up
  num: { fontFeatureSettings: ["ss01", "tnum"] },
  label: { fontWeight: W.medium, color: C.muted },
  value: { color: C.text },
  strong: { fontWeight: W.semibold, color: C.ink },
  iconText: { flexDirection: "row", alignItems: "flex-start" },
  iconTextLabel: { flexShrink: 1 },

  // 1. Header band: the site's dark page header, full page width on the first page
  hero: {
    marginTop: -PAGE_TOP, marginHorizontal: -PAD_X, paddingTop: 20, paddingBottom: 16 + OVERLAP, paddingHorizontal: PAD_X,
    backgroundColor: C.ink, overflow: "hidden", flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  heroAlone: { paddingBottom: 20, marginBottom: GAP },
  brand: { flexDirection: "row", alignItems: "center", flexShrink: 1, marginRight: 20 },
  logoBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.logo, overflow: "hidden", marginRight: 10 },
  // The logo file is a presentation square (mark + caption); zoom in so only the mark shows, as the site header does.
  logoImg: { position: "absolute", top: -16.2, left: -16.2, width: 68.4, height: 68.4 },
  brandText: { flexShrink: 1 },
  wordmark: { fontFamily: DISPLAY, fontSize: T.logo, lineHeight: 1.15, fontWeight: W.bold, color: C.white },
  tagline: { fontSize: T.caption, color: C.onDark, marginTop: 2 },
  heroRight: { alignItems: "flex-end", maxWidth: 260 },
  title: { fontFamily: DISPLAY, fontSize: T.title, lineHeight: 1.1, fontWeight: W.semibold, color: C.white, textAlign: "right" },
  subtitle: { color: C.onDark, marginTop: 2, textAlign: "right" },
  titleBar: { width: 32, height: 3, borderRadius: 1.5, backgroundColor: C.amber300, marginTop: 8 },

  // Document details: a white card overlapping the bottom of the band, one column per number or date
  ids: { marginTop: -OVERLAP, marginBottom: GAP },
  idRow: { flexDirection: "row", paddingVertical: 8 },
  idRowNext: { borderTopWidth: 1, borderTopColor: C.line },
  idCell: { flexGrow: 1, flexShrink: 0, paddingHorizontal: 12 },
  idCellNext: { borderLeftWidth: 1, borderLeftColor: C.line },
  idLabel: { fontSize: T.caption, fontWeight: W.medium, color: C.muted },
  idValue: { marginTop: 2 },

  // Cards: white, hairline border, 12 radius, a soft neutral shadow drawn as two faint layers underneath
  cardWrap: { position: "relative" },
  shadowFar: { position: "absolute", top: 3, left: 2, right: 2, bottom: -3.5, borderRadius: 14, backgroundColor: C.ink, opacity: 0.03 },
  shadowNear: { position: "absolute", top: 1, left: 0.6, right: 0.6, bottom: -1.4, borderRadius: 12.5, backgroundColor: C.ink, opacity: 0.045 },
  card: { flexGrow: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 12 },
  cardPad: { paddingVertical: 8, paddingHorizontal: 12 },
  // Notes and payment instructions: a quiet tinted panel instead of a white card
  callout: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },

  // Section headings: a brand line icon and the heading in ink
  heading: { marginBottom: 4 },
  headingFlush: { marginBottom: 0 },
  headingText: { fontWeight: W.semibold, color: C.ink },

  // 2–3. Parties
  parties: { flexDirection: "row", gap: 12 },
  partyName: { fontFamily: DISPLAY, fontSize: T.name, lineHeight: 1.25, fontWeight: W.semibold, color: C.ink, marginBottom: 2 },
  partyPairs: { marginTop: 4 },
  pairs: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },

  // 5. Trip and vehicle grid; the vehicle rows sit in a tinted strip at the bottom of the same card. Text starts
  // 6 in from the card edge (grid 5 + cell 1), 12 across (grid 4 + cell 8) like every card.
  grid: { flexDirection: "row", flexWrap: "wrap", paddingVertical: 5, paddingHorizontal: 4 },
  gridTint: { backgroundColor: C.surface, borderBottomLeftRadius: 11, borderBottomRightRadius: 11 },
  gridTintTop: { borderTopWidth: 1, borderTopColor: C.line },
  gridTintOnly: { borderTopLeftRadius: 11, borderTopRightRadius: 11 },
  gridCell: { width: "50%", flexDirection: "row", paddingVertical: 1, paddingHorizontal: 8 },
  gridLabel: { width: GRID_LABEL_W, flexShrink: 0, fontWeight: W.medium, color: C.muted },
  gridValue: { flex: 1 },

  // 6. Tables: a tinted header row and hairline rows, boxed with the card radius. Each row draws its own sides, and
  // the header row repeats at the top of every page the table runs onto.
  thead: {
    flexDirection: "row", backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderTopLeftRadius: 12, borderTopRightRadius: 12,
    paddingVertical: 4, paddingHorizontal: 12, fontSize: T.caption, fontWeight: W.medium, color: C.muted,
  },
  tr: { flexDirection: "row", paddingVertical: 4, paddingHorizontal: 12, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.white },
  trLast: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  // Column widths are measured per document (fareColumns, paymentColumns) so the longest figure always fits.
  colNo: { width: 18, color: C.muted },
  colDesc: { flex: 1, paddingRight: 8 },
  colFigure: { textAlign: "right" },
  lineDetail: { fontSize: T.caption, color: C.muted },
  colText: { paddingRight: 8 },

  // 7–8. Money row: payment summary on the left, totals and the total band on the right. Totals text, the band's
  // label and amount, and the amount in words share one inset (12), so the figures form one right-aligned column
  // with the table's amount column above them.
  money: { flexDirection: "row", gap: 12 },
  moneyAfterTable: { marginTop: GAP },
  moneyLeft: { flex: 1 },
  moneyRight: { width: MONEY_W },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1, paddingHorizontal: 12 },
  // Label and amount share a baseline: both line boxes end 3.5 below their baselines once the label is lifted 0.4.
  band: {
    flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", backgroundColor: C.brand600,
    borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12,
  },
  bandAfterRows: { marginTop: 6 },
  bandLabel: { fontWeight: W.medium, color: C.onAccent, marginBottom: 0.4 },
  bandAmount: { fontFamily: DISPLAY, fontSize: T.amount, lineHeight: 1.15, fontWeight: W.semibold, color: C.white, fontFeatureSettings: ["tnum"] },
  words: { marginTop: 4, paddingHorizontal: 12, fontSize: T.caption, color: C.muted, textAlign: "right" },
  boxHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  payRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1 },
  payTotal: { borderTopWidth: 1, borderTopColor: C.line, marginTop: 4, paddingTop: 4 },
  status: { fontSize: T.caption, fontWeight: W.medium, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 999 },
  noteLine: { marginBottom: 2 },

  // 10. Terms and signatory
  terms: { flexDirection: "row", gap: 20 },
  termsCol: { flex: 1 },
  termLine: { fontSize: T.caption, color: C.muted, marginBottom: 2 },
  sign: { width: 176, alignItems: "flex-end", justifyContent: "flex-end" },
  signFor: { fontWeight: W.semibold, color: C.ink, textAlign: "right" },
  signSpace: { height: 24 },
  signLine: { width: 160, height: 0.75, backgroundColor: C.ink, marginBottom: 4 },
  signName: { fontSize: T.caption, color: C.muted, textAlign: "right" },

  // 11. Footer band on every page: the site footer's ink, dots and glow. Two rows, each with the same type size on
  // both sides so the left and right texts share a baseline.
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, height: FOOTER_H, backgroundColor: C.ink, overflow: "hidden" },
  footerInner: { height: FOOTER_H, paddingHorizontal: PAD_X, justifyContent: "center" },
  footerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  footerRowNext: { marginTop: 2 },
  thanks: { fontSize: T.body, fontWeight: W.semibold, color: C.white },
  footerDoc: { fontSize: T.body, color: C.onDark },
  contacts: { flexDirection: "row", columnGap: 12 },
  contactText: { color: C.onDark },
  pageNo: { fontSize: T.caption, color: C.onDark, fontFeatureSettings: ["ss01", "tnum"] },

  watermark: {
    position: "absolute", top: 350, left: 0, right: 0, textAlign: "center", fontFamily: DISPLAY, fontSize: 92, fontWeight: W.semibold,
    color: C.brand600, opacity: 0.07, transform: "rotate(-28deg)",
  },
});

const STATUS_STYLE = {
  Paid: { backgroundColor: "#ecfdf5", color: "#047857" },
  "Partially paid": { backgroundColor: "#fffbeb", color: "#b45309" },
  Unpaid: { backgroundColor: "#fef2f2", color: "#b91c1c" },
  Refunded: { backgroundColor: C.surface, color: C.muted },
};

/**
 * The site's dark-band texture (globals.css, .page-hero and .site-footer): white dots on an 18px grid that fade
 * towards the bottom, under a soft brand glow. Positions are in points; the band clips it (overflow: hidden).
 */
function Backdrop({ id, width, height, glow, dots }: {
  id: string; width: number; height: number;
  /** Glow centre and radius in points, and its opacity at the centre. It fades out at 70% of the radius. */
  glow: { x: number; y: number; r: number; opacity: number };
  /** Dot opacity at the top, and the share of it left at the bottom (the site's mask). */
  dots: { opacity: number; bottom: number };
}) {
  const gap = 13.5; // 18px
  // Dots of one opacity share one path, each dot a round-capped stroke a hair long, which keeps the file small.
  // Opacity moves in steps of 0.02 so there are only a few paths.
  const byAlpha = new Map<number, string>();
  for (let y = gap / 2; y < height; y += gap) {
    const alpha = Math.round(dots.opacity * (1 - (1 - dots.bottom) * (y / height)) * 50) / 50;
    if (alpha <= 0) continue;
    let d = byAlpha.get(alpha) ?? "";
    for (let x = gap / 2; x < width; x += gap) d += `M${x} ${y}h0.01`;
    byAlpha.set(alpha, d);
  }
  return (
    <Svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }}>
      <Defs>
        <RadialGradient id={id}>
          <Stop offset={0} stopColor={C.brand500} stopOpacity={glow.opacity} />
          <Stop offset={0.7} stopColor={C.brand500} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {[...byAlpha].map(([alpha, d]) => (
        <Path key={alpha} d={d} fill="none" stroke={C.white} strokeOpacity={alpha} strokeWidth={1.5} strokeLinecap="round" />
      ))}
      <Circle cx={glow.x} cy={glow.y} r={glow.r} fill={`url(#${id})`} />
    </Svg>
  );
}

function Card({ children, style, padded = true }: { children: ReactNode; style?: Style; padded?: boolean }) {
  return (
    <View style={style ? [s.cardWrap, style] : s.cardWrap}>
      <View style={s.shadowFar} />
      <View style={s.shadowNear} />
      <View style={padded ? [s.card, s.cardPad] : s.card}>{children}</View>
    </View>
  );
}

/** An icon beside text, centred on the capitals of the first line, at the one icon gap. */
function IconText({ icon, size, fontSize, color, textStyle, children }: {
  icon: IconName; size: number; fontSize: number; color: string; textStyle: Style; children: ReactNode;
}) {
  return (
    <View style={s.iconText}>
      <View style={{ marginTop: capCentre(fontSize) - size / 2, marginRight: ICON_GAP }}>
        <Icon name={icon} size={size} color={color} />
      </View>
      <Text style={[s.iconTextLabel, { fontSize }, textStyle]}>{children}</Text>
    </View>
  );
}

/**
 * A section heading. `keepWith` is how much of what follows must fit under it on the same page; otherwise the
 * heading moves to the next page with its section.
 */
function Heading({ icon, children, flush, keepWith }: { icon: IconName; children: string; flush?: boolean; keepWith?: number }) {
  return (
    <View style={flush ? s.headingFlush : s.heading} {...(keepWith ? { minPresenceAhead: keepWith } : {})}>
      <IconText icon={icon} size={ICON.body} fontSize={T.body} color={C.brand600} textStyle={s.headingText}>{children}</IconText>
    </View>
  );
}

/**
 * Label–value pairs flowing along one line, so GSTIN, PAN and state don't take a row each. A pair that doesn't fit
 * moves to the next line whole, so a label never ends one line with its value on the next.
 */
function InlinePairs({ pairs, style }: { pairs: Pair[]; style?: Style }) {
  if (!pairs.length) return null;
  return (
    <View style={style ? [s.pairs, style] : s.pairs}>
      {pairs.map(([k, val]) => (
        <Text key={k}>
          <Text style={s.label}>{k} </Text>
          <Text style={s.value}>{keep(val)}</Text>
        </Text>
      ))}
    </View>
  );
}

/**
 * Columns for the details card: as few rows as fit (up to six to a row), every column as wide as its widest label
 * or value, the same columns on every row so the dividers line up.
 */
function idColumns(pairs: Pair[]) {
  const natural = ([k, val]: Pair) => Math.ceil(Math.max(textWidth(k, T.caption, W.medium), textWidth(keep(val), T.body))) + 24 + 1;
  for (let rows = Math.ceil(pairs.length / IDS_PER_ROW); rows <= pairs.length; rows += 1) {
    const perRow = Math.ceil(pairs.length / rows);
    const widths = Array.from({ length: perRow }, (_, c) => Math.max(...pairs.filter((_, i) => i % perRow === c).map(natural)));
    if (widths.reduce((sum, w) => sum + w, 0) <= CONTENT_W - 2) return { perRow, widths };
  }
  return { perRow: 1, widths: [CONTENT_W - 2] };
}

/** Document number, dates and booking references. */
function Ids({ pairs }: { pairs: Pair[] }) {
  const { perRow, widths } = idColumns(pairs);
  const rows: Pair[][] = [];
  for (let i = 0; i < pairs.length; i += perRow) rows.push(pairs.slice(i, i + perRow));
  return (
    <Card style={s.ids} padded={false}>
      {rows.map((row, r) => (
        <View key={r} style={r ? [s.idRow, s.idRowNext] : s.idRow}>
          {widths.map((width, c) => {
            const pair = row[c];
            return (
              <View key={c} style={[s.idCell, { flexBasis: width }, c && pair ? s.idCellNext : {}]}>
                {pair && <Text style={s.idLabel}>{pair[0]}</Text>}
                {pair && <Text style={s.idValue}>{keep(pair[1])}</Text>}
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

function Party({ p, icon }: { p: DocParty; icon: IconName }) {
  return (
    <Card style={{ flex: 1 }}>
      <Heading icon={icon}>{p.heading}</Heading>
      <Text style={s.partyName}>{p.name}</Text>
      {p.lines.flatMap((l) => parts(keep(l), PARTY_W)).map((l, i) => <Text key={i} style={fit(l, PARTY_W)}>{l}</Text>)}
      <InlinePairs pairs={p.pairs} style={s.partyPairs} />
    </Card>
  );
}

function GridCells({ pairs }: { pairs: Pair[] }) {
  return (
    <>
      {pairs.map(([k, val]) => (
        <View key={k} style={s.gridCell}>
          <Text style={s.gridLabel}>{k}</Text>
          <View style={s.gridValue}>
            {parts(keep(val), GRID_VALUE_W).map((part, i) => <Text key={i} style={fit(part, GRID_VALUE_W)}>{part}</Text>)}
          </View>
        </View>
      ))}
    </>
  );
}

type FareColumns = { qty: number; rate: number; amount: number; desc: number };

/** Figure columns as wide as their widest figure (at least the usual width), the description takes the rest. */
function fareColumns(v: DocView): FareColumns {
  const widest = (texts: string[], min: number) => Math.max(min, Math.ceil(Math.max(0, ...texts.map((t) => textWidth(t, T.body, W.regular, true))) + 12));
  const qty = v.showQty ? widest(v.lines.map((l) => (l.qty != null ? l.qty.toLocaleString("en-IN") : "")), 48) : 0;
  const rate = v.showQty ? widest(v.lines.map((l) => (l.rate != null ? inr(l.rate) : "")), 72) : 0;
  const amount = widest(v.lines.map((l) => inr(l.amount)), 82);
  return { qty, rate, amount, desc: ROW_W - 18 - 8 - qty - rate - amount };
}

/** How tall a fare row prints, so a heading is never left at the foot of a page without the first row. */
function rowHeight(line: DocLine, cols: FareColumns) {
  const lines = (text: string, size: number) => Math.max(1, Math.ceil((textWidth(text, size) * 1.1) / cols.desc));
  return 9 + (lines(line.label, T.body) + (line.detail ? lines(line.detail, T.caption) : 0)) * LINE;
}

function LineRow({ line, i, last, cols }: { line: DocLine; i: number; last: boolean; cols: FareColumns }) {
  const label = keep(line.label);
  const detail = line.detail ? keep(line.detail) : "";
  return (
    <View style={last ? [s.tr, s.trLast] : s.tr} wrap={false}>
      <Text style={[s.colNo, s.num]}>{i + 1}</Text>
      <View style={s.colDesc}>
        <Text style={fit(label, cols.desc)}>{label}</Text>
        {detail ? <Text style={[s.lineDetail, fit(detail, cols.desc, T.caption) ?? {}]}>{detail}</Text> : null}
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
    <Card>
      <View style={s.boxHead}>
        <Heading icon="wallet" flush>Payment summary</Heading>
        {p.status && <Text style={[s.status, STATUS_STYLE[p.status]]}>{p.status}</Text>}
      </View>
      {p.summary.map(([k, val], i) => (
        <View key={k} style={i === last ? [s.payRow, s.payTotal] : s.payRow}>
          <Text style={i === last ? s.strong : s.label}>{k}</Text>
          <Text style={i === last ? [s.num, s.strong] : [s.num, s.value]}>{keep(val)}</Text>
        </View>
      ))}
    </Card>
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <View style={s.callout}>
      <Heading icon="info">Notes</Heading>
      {notes.map((n, i) => <Text key={i} style={i < notes.length - 1 ? s.noteLine : {}}>{n}</Text>)}
    </View>
  );
}

/** Payment summary or notes on the left, totals and the total band on the right. */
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
          <View style={v.totals.rows.length ? [s.band, s.bandAfterRows] : s.band}>
            <Text style={s.bandLabel}>{v.totals.totalLabel}</Text>
            <Text style={s.bandAmount}>{inr(v.totals.total)}</Text>
          </View>
          <Text style={s.words}>{v.totals.words}</Text>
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
  const receipt = v.type === "receipt";
  const icon: IconName = receipt ? "wallet" : "receipt";
  const title = receipt ? "Payment" : "Fare breakup";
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
        <Heading icon={icon}>{title}</Heading>
        {head(false)}
        <LineRow line={first} i={0} last cols={cols} />
        {totals}
      </View>
    );
  }
  return (
    <>
      <Heading icon={icon} keepWith={THEAD_H + rowHeight(first, cols)}>{title}</Heading>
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

/** Text columns as wide as their longest entry (at least the usual width), the reference takes the rest. */
function paymentColumns(rows: PaymentRows) {
  const widest = (texts: string[], min: number, tabular = false) =>
    Math.max(min, Math.ceil(Math.max(0, ...texts.map((t) => textWidth(keep(t), T.body, W.regular, tabular))) + 12));
  const date = widest(rows.map((r) => r.date), 70);
  const mode = widest(rows.map((r) => r.mode), 80);
  const receipt = widest(rows.map((r) => r.receipt), 96);
  const amount = widest(rows.map((r) => inr(r.amount)), 80, true);
  return { date, mode, receipt, amount, reference: ROW_W - date - mode - receipt - amount };
}

/** Payments received against the document, with the same repeating header row as the fare table. */
function PaymentTable({ rows }: { rows: PaymentRows }) {
  const cols = paymentColumns(rows);
  const head = (fixed: boolean) => (
    <View style={s.thead} fixed={fixed}>
      <Text style={[s.colText, { width: cols.date }]}>Date</Text>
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
        <Text style={[s.colText, { width: cols.mode }]}>{r.mode}</Text>
        <Text style={[s.colText, { width: cols.reference }, fit(reference, cols.reference - 8) ?? {}]}>{reference}</Text>
        <Text style={[s.colText, { width: cols.receipt }]}>{keep(r.receipt)}</Text>
        <Text style={[s.colFigure, s.num, { width: cols.amount }]}>{inr(r.amount)}</Text>
      </View>
    );
  });
  if (rows.length === 1) {
    return (
      <View style={s.block} wrap={false}>
        <Heading icon="card">Payment details</Heading>
        {head(false)}
        {body}
      </View>
    );
  }
  return (
    <>
      <Heading icon="card" keepWith={THEAD_H + 2 * 20}>Payment details</Heading>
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
  if (m) return <Text style={s.wordmark}>{m[1]}<Text style={{ color: C.brand500 }}>{m[2]}</Text>{m[3] ?? ""}</Text>;
  const [head, domain] = brandParts(name);
  return <Text style={s.wordmark}>{head}<Text style={{ color: C.brand500 }}>{domain}</Text></Text>;
}

const contactIcon = (c: string): IconName => (c.includes("@") ? "mail" : /^[+\d(]/.test(c) ? "phone" : "globe");

/** The master A4 document: invoices, notes, quotations, receipts and vouchers all print through this. */
export function DocumentPdf({ view }: { view: DocView }) {
  const v = view;
  const title = sentenceCase(v.title);
  const docName = v.number === "Draft" ? `Draft ${title.toLowerCase()}` : `${title} ${v.number}`;
  const tripPairs = v.trip.pairs;
  const hasGrid = tripPairs.length > 0 || v.vehicle.length > 0;
  // The booking references sit with the document number and dates in one card under the header.
  const ids = [...v.meta, ...v.reference];
  // Without a payment summary the space beside the totals is free, so short notes go there.
  const notesBeside = !v.payment && !!v.totals && v.notes.length > 0;
  return (
    <Document title={docName} author={v.supplier.name} creator={v.brand.name} producer={v.brand.name}>
      <Page size="A4" style={s.page}>
        {/* 11. Footer on every page */}
        <View style={s.footer} fixed>
          <Backdrop id="footer-glow" width={PAGE_W} height={FOOTER_H} glow={{ x: PAGE_W * 0.15, y: 0, r: 160, opacity: 0.18 }} dots={{ opacity: 0.1, bottom: 0.15 }} />
          <View style={s.footerInner}>
            <View style={s.footerRow}>
              <Text style={s.thanks}>{v.footer.thanks}</Text>
              <Text style={s.footerDoc}>{docName}</Text>
            </View>
            <View style={[s.footerRow, s.footerRowNext]}>
              <View style={s.contacts}>
                {v.footer.contact.map((c) => (
                  <IconText key={c} icon={contactIcon(c)} size={ICON.caption} fontSize={T.caption} color={C.onDark} textStyle={s.contactText}>{c}</IconText>
                ))}
              </View>
              <Text style={s.pageNo} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
            </View>
          </View>
        </View>

        <View style={s.body}>
          {/* 1. Header band, with the document details card overlapping its lower edge */}
          <View style={ids.length ? s.hero : [s.hero, s.heroAlone]}>
            <Backdrop id="hero-glow" width={PAGE_W} height={110} glow={{ x: PAGE_W / 2, y: -20, r: 220, opacity: 0.28 }} dots={{ opacity: 0.16, bottom: 0.55 }} />
            <View style={s.brand}>
              {v.brand.logoPath && (
                <View style={s.logoBox}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
                  <Image src={v.brand.logoPath} style={s.logoImg} />
                </View>
              )}
              <View style={s.brandText}>
                <Wordmark name={v.brand.name} />
                {v.brand.tagline ? <Text style={s.tagline}>{v.brand.tagline}</Text> : null}
              </View>
            </View>
            <View style={s.heroRight}>
              <Text style={s.title}>{title}</Text>
              {v.subtitle ? <Text style={s.subtitle}>{v.subtitle}</Text> : null}
              <View style={s.titleBar} />
            </View>
          </View>
          {/* Document number and dates, then 4. the booking references, all in one card */}
          {ids.length > 0 && <Ids pairs={ids} />}

          {/* 2–3. Supplier and customer */}
          <View style={[s.parties, s.block]} wrap={false}>
            <Party p={v.supplier} icon="building" />
            {v.customer && <Party p={v.customer} icon="user" />}
          </View>

          {/* 5. Trip details (fields depend on the service type), then the vehicle */}
          {hasGrid && (
            <View style={s.block} wrap={false}>
              <Heading icon={tripPairs.length ? "route" : "bus"}>{v.trip.heading || "Vehicle"}</Heading>
              <Card padded={false}>
                {tripPairs.length > 0 && <View style={s.grid}><GridCells pairs={tripPairs} /></View>}
                {v.vehicle.length > 0 && (
                  <View style={[s.grid, s.gridTint, tripPairs.length ? s.gridTintTop : s.gridTintOnly]}>
                    <GridCells pairs={v.vehicle} />
                  </View>
                )}
              </Card>
            </View>
          )}

          {/* 6–8. Fare breakup, then the payment summary beside the totals and the total band */}
          {v.lines.length > 0 ? (
            <FareTable v={v} notesBeside={notesBeside} />
          ) : (v.totals || v.payment) && (
            <MoneyRow v={v} notesBeside={notesBeside} style={s.block} />
          )}

          {/* 9. Payment details */}
          {v.payment && v.payment.rows.length > 0 && <PaymentTable rows={v.payment.rows} />}
          {v.payment && v.payment.instructions.length > 0 && (
            <View style={[s.callout, s.block]} wrap={false}>
              <Heading icon="bank">How to pay the balance</Heading>
              <InlinePairs pairs={v.payment.instructions} />
            </View>
          )}

          {v.notes.length > 0 && !notesBeside && (
            <View style={s.block} wrap={false}>
              <Notes notes={v.notes} />
            </View>
          )}

          {/* 10. Terms, declarations and signatory */}
          <View style={s.terms} wrap={false}>
            <View style={s.termsCol}>
              {v.terms.length > 0 && <Heading icon="file">Terms and conditions</Heading>}
              {v.terms.map((t, i) => <Text key={i} style={s.termLine}>{`${i + 1}. ${t}`}</Text>)}
              {v.declarations.length > 0 && <Text style={[s.termLine, { marginTop: v.terms.length ? 2 : 0 }]}>{v.declarations.join(" ")}</Text>}
            </View>
            <View style={s.sign}>
              <Text style={s.signFor}>For {v.signatory.forName}</Text>
              <View style={s.signSpace} />
              <View style={s.signLine} />
              <Text style={s.signName}>{v.signatory.name ? `${v.signatory.name}, ` : ""}{v.signatory.title}</Text>
            </View>
          </View>
        </View>

        {/* Drawn last so DRAFT, CANCELLED or TEST shows over the cards too */}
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
