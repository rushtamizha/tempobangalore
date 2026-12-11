import "server-only";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { addressLine } from "@/modules/content/placeholders";
import { getSettings } from "@/modules/content/queries";
import type { SiteSettings } from "@/modules/content/types";
import type { BillingSettings } from "../documents/model";

/**
 * Billing details live in the settings table under key "billing" with is_public = false, so the public
 * site never reads bank or tax details. Anything not saved yet falls back to the site settings.
 */
export function billingDefaults(site: SiteSettings): BillingSettings {
  const a = site.address;
  return {
    legalName: site.legalName || site.name,
    brandName: site.name,
    tagline: site.tagline,
    address: addressLine(a, "\n"),
    stateName: a.region || "Karnataka",
    stateCode: "29",
    gstin: "",
    pan: "",
    phone: site.phone,
    email: site.email,
    website: site.domain,
    gstRegistered: false,
    gstRate: 5,
    sac: "996601",
    taxConfirmed: false,
    prefixes: { invoice: "TTB", proforma: "PI", credit: "CN", debit: "DN", receipt: "RCPT", quotation: "QT" },
    bank: { accountName: "", bankName: "", accountNumber: "", ifsc: "", upiId: "" },
    signatoryName: "",
    signatoryTitle: "Authorised signatory",
    invoiceTerms: site.cancellationTerms ? [site.cancellationTerms] : [],
    quotationTerms: site.cancellationTerms ? [site.cancellationTerms] : [],
    voucherNotes: [],
    thanks: `Thank you for travelling with ${site.name}.`,
    quoteValidDays: 7,
  };
}

export async function getBillingSettings(): Promise<BillingSettings> {
  const [{ site }, row] = await Promise.all([
    getSettings(),
    serviceClient().from("settings").select("value").eq("key", "billing").maybeSingle(),
  ]);
  const d = billingDefaults(site);
  const v = (row.data?.value ?? {}) as Partial<BillingSettings>;
  return { ...d, ...v, prefixes: { ...d.prefixes, ...v.prefixes }, bank: { ...d.bank, ...v.bank } };
}

/**
 * Make these the default terms for new quotations or invoices. The quotation and invoice screens call this when the
 * owner ticks "use these terms for future ... too", so changing the terms doesn't need a trip to Billing.
 */
export async function saveDefaultTerms(key: "quotationTerms" | "invoiceTerms", terms: string[]): Promise<boolean> {
  const db = serviceClient();
  const { data: row } = await db.from("settings").select("value").eq("key", "billing").maybeSingle();
  const value = { ...((row?.value ?? {}) as Record<string, unknown>), [key]: terms };
  const { error } = await db.from("settings").upsert({ key: "billing", value, is_public: false, updated_at: new Date().toISOString() });
  return !error;
}

const text = (max: number) => z.string().trim().max(max);
const prefix = z.string().trim().min(1, "Required").max(6, "Up to 6 letters").regex(/^[A-Z0-9]+$/, "Capital letters and digits only");
const lines = z.array(z.string().trim().min(1).max(400)).max(12);

export const billingSchema = z.object({
  legalName: text(120).min(2, "Required"),
  brandName: text(60).min(2, "Required"),
  tagline: text(120),
  address: text(400).min(5, "Required"),
  stateName: text(40).min(2, "Required"),
  stateCode: z.string().trim().regex(/^\d{2}$/, "Two digits, e.g. 29 for Karnataka"),
  gstin: z.string().trim().toUpperCase().refine((v) => v === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "Check the GSTIN (15 characters)"),
  pan: z.string().trim().toUpperCase().refine((v) => v === "" || /^[A-Z]{5}\d{4}[A-Z]$/.test(v), "Check the PAN (10 characters)"),
  phone: text(30),
  email: z.string().trim().max(120).refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Check the email"),
  website: text(80),
  gstRegistered: z.boolean(),
  gstRate: z.coerce.number().min(0).max(28),
  sac: z.string().trim().regex(/^\d{4,8}$/, "Digits only"),
  taxConfirmed: z.boolean(),
  prefixes: z.object({ invoice: prefix, proforma: prefix, credit: prefix, debit: prefix, receipt: prefix, quotation: prefix }),
  bank: z.object({
    accountName: text(120), bankName: text(80), accountNumber: z.string().trim().regex(/^\d{0,20}$/, "Digits only"),
    ifsc: z.string().trim().toUpperCase().refine((v) => v === "" || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Check the IFSC (11 characters)"),
    upiId: z.string().trim().max(80).refine((v) => v === "" || /^[\w.-]+@[\w.-]+$/.test(v), "Check the UPI ID"),
  }),
  signatoryName: text(80),
  signatoryTitle: text(60),
  invoiceTerms: lines,
  quotationTerms: lines,
  voucherNotes: lines,
  thanks: text(160),
  quoteValidDays: z.coerce.number().int().min(1).max(90),
}).strict().superRefine((v, ctx) => {
  if (v.gstRegistered && !v.gstin) ctx.addIssue({ code: "custom", path: ["gstin"], message: "Add the GSTIN or switch off GST" });
  if (v.gstin && v.gstin.slice(0, 2) !== v.stateCode) ctx.addIssue({ code: "custom", path: ["stateCode"], message: "The GSTIN starts with a different state code" });
});
