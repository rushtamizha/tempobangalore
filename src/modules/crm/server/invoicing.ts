import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import type { InvoicePurpose } from "../documents/model";
import { getBillingSettings } from "./billing";
import { num } from "./common";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Everything the "Create invoice" chooser needs for one booking. Plain data, safe to pass to the browser. */
export interface InvoiceOptions {
  bookingId: string;
  reference: string;
  customer: string;
  tripDate: string;
  status: string;
  isTest: boolean;
  gstRate: number; // 0 when the business isn't GST-registered
  /** Money received that no invoice covers yet (refunds and voided payments left out). */
  payments: { id: string; kind: string; amount: number; paidOn: string; mode: string; receipt: string }[];
  /** Issued advance and part invoices. */
  prior: { number: string; purpose: InvoicePurpose; total: number; taxable: number }[];
  finalIssued: boolean;
  draftId: string | null;
  /** The final invoice: trip balance and extra charges, before GST, and the total with GST. */
  final: { agreedGross: number | null; tripTaxable: number | null; chargesTaxable: number; total: number | null };
}

/** Invoice options for the given bookings (one query per table, not per booking). */
export async function invoiceOptionsFor(bookingIds: string[]): Promise<Map<string, InvoiceOptions>> {
  const out = new Map<string, InvoiceOptions>();
  if (!bookingIds.length) return out;
  const db = serviceClient();
  const [{ data: bookings }, { data: pays }, { data: docs }, { data: charges }, settings] = await Promise.all([
    db.from("bookings").select("id, reference, guest_name, start_at, status, is_test, customer_total, fare_snapshot").in("id", bookingIds),
    db.from("payments").select("id, booking_id, kind, amount, paid_on, mode, receipt_number").in("booking_id", bookingIds)
      .is("document_id", null).is("voided_at", null).neq("kind", "refund").order("paid_on"),
    db.from("documents").select("id, booking_id, number, status, total, taxable, data").in("booking_id", bookingIds).eq("kind", "invoice").neq("status", "cancelled"),
    db.from("booking_charges").select("booking_id, amount").in("booking_id", bookingIds).eq("bill_customer", true),
    getBillingSettings(),
  ]);
  const rate = settings.gstRegistered ? settings.gstRate : 0;
  for (const b of (bookings ?? []) as any[]) {
    const myDocs = ((docs ?? []) as any[]).filter((d) => d.booking_id === b.id);
    const prior = myDocs.filter((d) => d.status === "issued" && (d.data?.purpose === "advance" || d.data?.purpose === "part"))
      .map((d) => ({ number: d.number as string, purpose: d.data.purpose as InvoicePurpose, total: num(d.total), taxable: num(d.taxable) }));
    const finalIssued = myDocs.some((d) => d.status === "issued" && (d.data?.purpose ?? "final") === "final");
    const fare = b.fare_snapshot?.fare;
    const agreedGross = b.customer_total != null ? num(b.customer_total) : fare?.kind === "priced" ? num(fare.total) : null;
    const priorTaxable = prior.reduce((s, p) => s + p.taxable, 0);
    const tripTaxable = agreedGross == null ? null : Math.max(0, r2(agreedGross / (1 + rate / 100) - priorTaxable));
    const chargesTaxable = r2(((charges ?? []) as any[]).filter((c) => c.booking_id === b.id).reduce((s, c) => s + num(c.amount), 0));
    out.set(b.id, {
      bookingId: b.id, reference: b.reference, customer: b.guest_name, tripDate: String(b.start_at), status: b.status, isTest: Boolean(b.is_test),
      gstRate: rate,
      payments: ((pays ?? []) as any[]).filter((p) => p.booking_id === b.id).map((p) => ({
        id: p.id, kind: p.kind, amount: num(p.amount), paidOn: p.paid_on, mode: p.mode, receipt: p.receipt_number ?? "",
      })),
      prior,
      finalIssued,
      draftId: myDocs.find((d) => d.status === "draft")?.id ?? null,
      final: {
        agreedGross, tripTaxable, chargesTaxable,
        total: tripTaxable == null ? null : Math.round((tripTaxable + chargesTaxable) * (1 + rate / 100)),
      },
    });
  }
  return out;
}

/**
 * Bookings waiting for an invoice: money received that no invoice covers yet, or a finished trip without its final
 * invoice. Declined bookings and bookings whose final invoice is issued drop off the list.
 */
export async function readyToInvoice(): Promise<InvoiceOptions[]> {
  const db = serviceClient();
  const [{ data: paid }, { data: done }] = await Promise.all([
    db.from("payments").select("booking_id").is("document_id", null).is("voided_at", null).neq("kind", "refund").limit(1000),
    db.from("bookings").select("id").eq("status", "completed").limit(1000),
  ]);
  const ids = [...new Set([...(paid ?? []).map((p) => p.booking_id as string), ...(done ?? []).map((b) => b.id as string)])];
  const options = await invoiceOptionsFor(ids.slice(0, 300));
  return [...options.values()]
    .filter((o) => !o.finalIssued && o.status !== "declined" && (o.payments.length > 0 || o.status === "completed"))
    .sort((a, b) => a.tripDate.localeCompare(b.tripDate));
}
