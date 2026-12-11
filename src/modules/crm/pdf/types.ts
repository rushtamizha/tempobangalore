/** Everything one printed document shows. Builders fill it; the master template prints only what's filled. */
export type DocType = "invoice" | "proforma" | "credit_note" | "debit_note" | "quotation" | "receipt" | "voucher" | "statement";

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
  /** The business or customer name, for the PDF's details. */
  name: string;
  /**
   * One labelled row per detail, labels in a column: the main name first, then a contact person, the address (may hold
   * line breaks), phone, email, GSTIN or PAN, state and place of supply.
   */
  rows: Pair[];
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
    /** `booking` is set on a statement, which lists payments for several bookings. */
    rows: { date: string; mode: string; reference: string; receipt: string; amount: number; booking?: string }[];
    instructions: Pair[]; // bank and UPI details when money is still due
  } | null;
  terms: string[];
  declarations: string[];
  notes: string[];
  /** Null on a computer-generated statement, which carries no signature. */
  signatory: { forName: string; name: string; title: string } | null;
  footer: { thanks: string; contact: string[] };
  watermark: "DRAFT" | "CANCELLED" | "TEST" | null;
}
