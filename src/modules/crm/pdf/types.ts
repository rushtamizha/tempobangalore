/** Everything one printed document shows. Builders fill it; the master template prints only what's filled. */
export type DocType = "invoice" | "proforma" | "credit_note" | "debit_note" | "quotation" | "receipt" | "voucher";

export type Pair = [label: string, value: string];

export interface DocLine {
  label: string;
  detail?: string;
  qty?: number | null;
  rate?: number | null;
  amount: number;
}

export interface DocParty {
  heading: string;
  name: string;
  lines: string[]; // address, phone, email … already formatted
  pairs: Pair[]; // GSTIN, PAN, state and code, place of supply …
}

export interface DocView {
  type: DocType;
  title: string; // "TAX INVOICE", "PROFORMA INVOICE", "BOOKING VOUCHER" …
  subtitle?: string; // e.g. "Advance payment request", "Against invoice TTB/26-27/0001"
  number: string; // document number, or "Draft"
  meta: Pair[]; // header block under the title
  brand: { name: string; tagline: string; logoPath: string | null };
  supplier: DocParty;
  customer: DocParty | null;
  reference: Pair[];
  trip: { heading: string; pairs: Pair[] };
  vehicle: Pair[];
  lines: DocLine[];
  showQty: boolean;
  totals: {
    rows: Pair[]; // subtotal, discount, taxable value, CGST, SGST, IGST, round off (already formatted)
    totalLabel: string; // "Total amount", "Amount received" …
    total: number;
    words: string;
  } | null;
  payment: {
    summary: Pair[];
    status: "Paid" | "Partially paid" | "Unpaid" | "Refunded" | null;
    rows: { date: string; mode: string; reference: string; receipt: string; amount: number }[];
    instructions: Pair[]; // bank and UPI details when money is still due
  } | null;
  terms: string[];
  declarations: string[];
  notes: string[];
  signatory: { forName: string; name: string; title: string };
  footer: { thanks: string; contact: string[] };
  watermark: "DRAFT" | "CANCELLED" | "TEST" | null;
}
