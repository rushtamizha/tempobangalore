import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import type { DocLine, DocParty, DocView, Pair } from "./types";

// Brand palette: royal blue, gold and white.
const C = {
  royal: "#1d3fa6",
  navy: "#0f1f4d",
  gold: "#c9a227",
  goldSoft: "#fbf4dc",
  ink: "#0b1220",
  muted: "#5b6474",
  line: "#e3e8f2",
  surface: "#f5f7fc",
  zebra: "#fafbfe",
  white: "#ffffff",
  green: "#0f7a4a",
  amber: "#9a6a00",
  red: "#b42318",
};

const inr = (n: number) => `₹ ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Line spacing lives on the body wrapper, not the page: react-pdf misplaces the fixed footer's page-number text
// when it inherits a line height. A unitless lineHeight is multiplied by the same element's fontSize (18 when that
// element sets none), so the wrapper sets both.
const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 52, paddingHorizontal: 32, fontFamily: "Inter", fontSize: 8.6, color: C.ink },
  body: { fontSize: 8.6, lineHeight: 1.35 },
  // 1. Header
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logo: { width: 40, height: 40, borderRadius: 8, marginRight: 9, objectFit: "cover" },
  brandName: { fontSize: 17, lineHeight: 1.2, fontWeight: 700, color: C.navy, letterSpacing: -0.2 },
  brandDomain: { color: C.royal },
  tagline: { fontSize: 8, color: C.muted, marginTop: 5, maxWidth: 230 },
  titleBox: { alignItems: "flex-end", maxWidth: 260 },
  title: { fontSize: 19, fontWeight: 700, color: C.royal, letterSpacing: 1, lineHeight: 1.15 },
  subtitle: { fontSize: 8.2, color: C.muted, marginTop: 1, textAlign: "right" },
  titleBar: { width: 54, height: 3, backgroundColor: C.gold, marginTop: 5, marginBottom: 5, borderRadius: 2 },
  metaRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 1 },
  metaLabel: { color: C.muted, width: 78, textAlign: "right", marginRight: 8 },
  metaValue: { fontWeight: 600, minWidth: 92, textAlign: "right" },
  rule: { height: 1.2, backgroundColor: C.gold, marginTop: 7, marginBottom: 8 },
  // 2–3. Parties
  parties: { flexDirection: "row", gap: 10 },
  party: { flex: 1, backgroundColor: C.surface, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  partyHeading: { fontSize: 7.2, fontWeight: 700, color: C.royal, letterSpacing: 1.1, marginBottom: 3 },
  partyName: { fontSize: 10.2, lineHeight: 1.3, fontWeight: 700, marginBottom: 1.5 },
  partyPairs: { marginTop: 2.5 },
  // 4. Reference strip
  refRow: { marginTop: 6, borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingVertical: 4, paddingHorizontal: 10 },
  // Sections
  section: { marginTop: 8 },
  sectionHeading: { fontSize: 7.2, fontWeight: 700, color: C.royal, letterSpacing: 1.1, marginBottom: 4 },
  // 5. Trip and vehicle grid
  grid: { flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingVertical: 3.5 },
  gridCell: { width: "50%", flexDirection: "row", paddingVertical: 1.8, paddingHorizontal: 8 },
  gridLabel: { color: C.muted, width: 94 },
  gridValue: { flex: 1, fontWeight: 600 },
  gridDivider: { width: "100%", height: 1, backgroundColor: C.line, marginVertical: 3 },
  // 6. Fare table
  tableHead: { flexDirection: "row", backgroundColor: C.navy, color: C.white, borderTopLeftRadius: 6, borderTopRightRadius: 6, paddingVertical: 5, paddingHorizontal: 8, fontWeight: 600, fontSize: 7.8 },
  tableRow: { flexDirection: "row", paddingVertical: 3.5, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  colNo: { width: 18 },
  colDesc: { flex: 1, paddingRight: 8 },
  colQty: { width: 48, textAlign: "right" },
  colRate: { width: 72, textAlign: "right" },
  colAmt: { width: 82, textAlign: "right" },
  lineDetail: { color: C.muted, fontSize: 7.4 },
  // 7–8. Money row: payment summary on the left, totals and the highlighted total on the right
  money: { flexDirection: "row", gap: 12, marginTop: 8 },
  moneyLeft: { flex: 1 },
  moneyRight: { width: 250 },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.5, paddingHorizontal: 8 },
  band: { marginTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: C.royal, borderRadius: 6, borderLeftWidth: 5, borderLeftColor: C.gold, paddingVertical: 8, paddingHorizontal: 12 },
  bandLabel: { color: C.white, fontSize: 8.4, fontWeight: 600, letterSpacing: 1.1 },
  bandAmount: { color: C.white, fontSize: 15.5, lineHeight: 1.2, fontWeight: 700 },
  words: { marginTop: 4, fontSize: 8, color: C.muted, textAlign: "right" },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 9 },
  boxHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 },
  payRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.4 },
  payTotal: { borderTopWidth: 1, borderTopColor: C.line, marginTop: 2, paddingTop: 3 },
  status: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 9, fontSize: 7.2, fontWeight: 700, letterSpacing: 0.5 },
  // 9. Payment details
  smallHead: { flexDirection: "row", paddingVertical: 3.5, paddingHorizontal: 8, backgroundColor: C.surface, fontSize: 7.4, color: C.muted, fontWeight: 600 },
  smallRow: { flexDirection: "row", paddingVertical: 3.5, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: C.line },
  howToPay: { marginTop: 8, backgroundColor: C.goldSoft, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  // 10. Terms and signatory
  terms: { flexDirection: "row", gap: 16, marginTop: 10 },
  termsCol: { flex: 1 },
  termLine: { fontSize: 7.6, color: C.muted, marginBottom: 1.5 },
  sign: { width: 170, alignItems: "flex-end", justifyContent: "flex-end" },
  signFor: { fontSize: 8.4, fontWeight: 600, textAlign: "right" },
  signSpace: { height: 24 },
  signLine: { borderTopWidth: 1, borderTopColor: C.ink, width: 150, paddingTop: 3, textAlign: "right", fontSize: 7.8 },
  // 11. Footer
  footer: { position: "absolute", left: 32, right: 32, bottom: 20, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, flexDirection: "row", justifyContent: "space-between", fontSize: 7.6, color: C.muted },
  thanks: { color: C.royal, fontWeight: 600 },
  watermark: { position: "absolute", top: 320, left: 0, right: 0, textAlign: "center", fontSize: 86, fontWeight: 700, color: C.royal, opacity: 0.07, transform: "rotate(-28deg)" },
});

const STATUS_STYLE = {
  Paid: { backgroundColor: "#e5f6ee", color: C.green },
  "Partially paid": { backgroundColor: C.goldSoft, color: C.amber },
  Unpaid: { backgroundColor: "#fdecea", color: C.red },
  Refunded: { backgroundColor: C.surface, color: C.muted },
};

/** Label–value pairs as one flowing line, so GSTIN, PAN and state don't take a row each. */
function InlinePairs({ pairs, style }: { pairs: Pair[]; style?: Styles[string] }) {
  if (!pairs.length) return null;
  return (
    <Text style={style}>
      {pairs.map(([k, val], i) => (
        <Text key={k}>
          {i ? "    " : ""}
          <Text style={{ color: C.muted }}>{k} </Text>
          <Text style={{ fontWeight: 600 }}>{val}</Text>
        </Text>
      ))}
    </Text>
  );
}

function Party({ p }: { p: DocParty }) {
  return (
    <View style={s.party}>
      <Text style={s.partyHeading}>{p.heading.toUpperCase()}</Text>
      <Text style={s.partyName}>{p.name}</Text>
      {p.lines.map((l, i) => <Text key={i}>{l}</Text>)}
      <InlinePairs pairs={p.pairs} style={s.partyPairs} />
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return <Text style={s.sectionHeading}>{children.toUpperCase()}</Text>;
}

function GridCells({ pairs }: { pairs: Pair[] }) {
  return (
    <>
      {pairs.map(([k, val]) => (
        <View key={k} style={s.gridCell}>
          <Text style={s.gridLabel}>{k}</Text>
          <Text style={s.gridValue}>{val}</Text>
        </View>
      ))}
    </>
  );
}

function LineRow({ line, i, showQty }: { line: DocLine; i: number; showQty: boolean }) {
  return (
    <View style={[s.tableRow, i % 2 ? { backgroundColor: C.zebra } : {}]} wrap={false}>
      <Text style={s.colNo}>{i + 1}</Text>
      <View style={s.colDesc}>
        <Text>{line.label}</Text>
        {line.detail ? <Text style={s.lineDetail}>{line.detail}</Text> : null}
      </View>
      {showQty && <Text style={s.colQty}>{line.qty != null ? line.qty.toLocaleString("en-IN") : ""}</Text>}
      {showQty && <Text style={s.colRate}>{line.rate != null ? inr(line.rate) : ""}</Text>}
      <Text style={s.colAmt}>{inr(line.amount)}</Text>
    </View>
  );
}

function PaymentSummary({ p }: { p: NonNullable<DocView["payment"]> }) {
  const last = p.summary.length - 1;
  return (
    <View style={s.box}>
      <View style={s.boxHead}>
        <Text style={[s.sectionHeading, { marginBottom: 0 }]}>PAYMENT SUMMARY</Text>
        {p.status && <Text style={[s.status, STATUS_STYLE[p.status]]}>{p.status.toUpperCase()}</Text>}
      </View>
      {p.summary.map(([k, val], i) => (
        <View key={k} style={[s.payRow, i === last ? s.payTotal : {}]}>
          <Text style={{ color: i === last ? C.ink : C.muted, fontWeight: i === last ? 600 : 400 }}>{k}</Text>
          <Text style={{ fontWeight: i === last ? 700 : 600 }}>{val}</Text>
        </View>
      ))}
    </View>
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <>
      <Heading>Notes</Heading>
      {notes.map((n, i) => <Text key={i} style={{ marginBottom: 1.5 }}>{n}</Text>)}
    </>
  );
}

/** The master A4 document: invoices, notes, quotations, receipts and vouchers all print through this. */
export function DocumentPdf({ view }: { view: DocView }) {
  const v = view;
  const tripPairs = v.trip.pairs;
  const hasGrid = tripPairs.length > 0 || v.vehicle.length > 0;
  // Without a payment summary the space beside the totals is free, so short notes go there.
  const notesBeside = !v.payment && !!v.totals && v.notes.length > 0;
  return (
    <Document title={`${v.title} ${v.number}`} author={v.supplier.name} creator={v.brand.name} producer={v.brand.name}>
      <Page size="A4" style={s.page}>
        {v.watermark && <Text style={s.watermark} fixed>{v.watermark}</Text>}

        {/* 11. Footer on every page */}
        <View style={s.footer} fixed>
          <View>
            <Text style={s.thanks}>{v.footer.thanks}</Text>
            <Text>{v.footer.contact.join("  ·  ")}</Text>
          </View>
          <Text render={({ pageNumber, totalPages }) => `${v.number} · Page ${pageNumber} of ${totalPages}`} />
        </View>

        <View style={s.body}>
          {/* 1. Header */}
          <View style={s.header}>
            <View>
              <View style={s.brandRow}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
                {v.brand.logoPath && <Image src={v.brand.logoPath} style={s.logo} />}
                <Text style={s.brandName}>{brandParts(v.brand.name)[0]}<Text style={s.brandDomain}>{brandParts(v.brand.name)[1]}</Text></Text>
              </View>
              {v.brand.tagline ? <Text style={s.tagline}>{v.brand.tagline}</Text> : null}
            </View>
            <View style={s.titleBox}>
              <Text style={s.title}>{v.title}</Text>
              {v.subtitle ? <Text style={s.subtitle}>{v.subtitle}</Text> : null}
              <View style={s.titleBar} />
              {v.meta.map(([k, val]) => (
                <View key={k} style={s.metaRow}>
                  <Text style={s.metaLabel}>{k}</Text>
                  <Text style={s.metaValue}>{val}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={s.rule} />

          {/* 2–3. Supplier and customer */}
          <View style={s.parties} wrap={false}>
            <Party p={v.supplier} />
            {v.customer && <Party p={v.customer} />}
          </View>

          {/* 4. Booking reference */}
          {v.reference.length > 0 && (
            <View style={s.refRow} wrap={false}>
              <InlinePairs pairs={v.reference} />
            </View>
          )}

          {/* 5. Trip details (fields depend on the service type), then the vehicle */}
          {hasGrid && (
            <View style={s.section} wrap={false}>
              <Heading>{v.trip.heading || "Vehicle"}</Heading>
              <View style={s.grid}>
                <GridCells pairs={tripPairs} />
                {tripPairs.length > 0 && v.vehicle.length > 0 && <View style={s.gridDivider} />}
                <GridCells pairs={v.vehicle} />
              </View>
            </View>
          )}

          {/* 6. Fare breakup */}
          {v.lines.length > 0 && (
            <View style={s.section}>
              <Heading>{v.type === "receipt" ? "Payment" : "Fare breakup"}</Heading>
              <View style={s.tableHead}>
                <Text style={s.colNo}>#</Text>
                <Text style={s.colDesc}>Description</Text>
                {v.showQty && <Text style={s.colQty}>Qty</Text>}
                {v.showQty && <Text style={s.colRate}>Rate</Text>}
                <Text style={s.colAmt}>Amount</Text>
              </View>
              {v.lines.map((l, i) => <LineRow key={i} line={l} i={i} showQty={v.showQty} />)}
            </View>
          )}

          {/* 7–8. Payment summary beside the totals and the highlighted total */}
          {(v.totals || v.payment) && (
            <View style={s.money} wrap={false}>
              <View style={s.moneyLeft}>
                {v.payment ? <PaymentSummary p={v.payment} /> : notesBeside && <Notes notes={v.notes} />}
              </View>
              {v.totals && (
                <View style={s.moneyRight}>
                  {v.totals.rows.map(([k, val]) => (
                    <View key={k} style={s.totalsRow}>
                      <Text style={{ color: C.muted }}>{k}</Text>
                      <Text style={{ fontWeight: 600 }}>{val}</Text>
                    </View>
                  ))}
                  <View style={s.band}>
                    <Text style={s.bandLabel}>{v.totals.totalLabel.toUpperCase()}</Text>
                    <Text style={s.bandAmount}>{inr(v.totals.total)}</Text>
                  </View>
                  <Text style={s.words}>{v.totals.words}</Text>
                </View>
              )}
            </View>
          )}

          {/* 9. Payment details */}
          {v.payment && v.payment.rows.length > 0 && (
            <View style={s.section} wrap={false}>
              <Heading>Payment details</Heading>
              <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 6 }}>
                <View style={s.smallHead}>
                  <Text style={{ width: 70 }}>Date</Text>
                  <Text style={{ width: 80 }}>Mode</Text>
                  <Text style={{ flex: 1 }}>Reference</Text>
                  <Text style={{ width: 96 }}>Receipt</Text>
                  <Text style={{ width: 80, textAlign: "right" }}>Amount</Text>
                </View>
                {v.payment.rows.map((r, i) => (
                  <View key={i} style={s.smallRow}>
                    <Text style={{ width: 70 }}>{r.date}</Text>
                    <Text style={{ width: 80 }}>{r.mode}</Text>
                    <Text style={{ flex: 1 }}>{r.reference}</Text>
                    <Text style={{ width: 96 }}>{r.receipt}</Text>
                    <Text style={{ width: 80, textAlign: "right" }}>{inr(r.amount)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          {v.payment && v.payment.instructions.length > 0 && (
            <View style={s.howToPay} wrap={false}>
              <Text style={[s.sectionHeading, { marginBottom: 2 }]}>HOW TO PAY THE BALANCE</Text>
              <InlinePairs pairs={v.payment.instructions} />
            </View>
          )}

          {v.notes.length > 0 && !notesBeside && (
            <View style={s.section} wrap={false}>
              <Notes notes={v.notes} />
            </View>
          )}

          {/* 10. Terms, declarations and signatory */}
          <View style={s.terms} wrap={false}>
            <View style={s.termsCol}>
              {v.terms.length > 0 && <Heading>Terms and conditions</Heading>}
              {v.terms.map((t, i) => <Text key={i} style={s.termLine}>{`${i + 1}. ${t}`}</Text>)}
              {v.declarations.length > 0 && <Text style={[s.termLine, { marginTop: v.terms.length ? 3 : 0 }]}>{v.declarations.join(" ")}</Text>}
            </View>
            <View style={s.sign}>
              <Text style={s.signFor}>For {v.signatory.forName}</Text>
              <View style={s.signSpace} />
              <Text style={s.signLine}>{v.signatory.name ? `${v.signatory.name}, ` : ""}{v.signatory.title}</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/** "TTBooking.in" → ["TTBooking", ".in"] so the domain part can take the brand blue. */
function brandParts(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}
