import { z } from "zod";

/* Form schemas shared by the CRM actions (a "use server" file may only export async functions). */

const optText = (max: number) => z.string().trim().max(max).optional().default("");
const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time");
/** Terms printed on one quotation or invoice: one per line, the same limits as the default terms in Billing. */
export const termsSchema = z.array(z.string().trim().min(1).max(400, "Keep each line under 400 characters")).max(12, "Up to 12 lines");

export const tripFormSchema = z.object({
  pickup: z.string().trim().min(2, "Add the pickup location").max(300),
  destination: z.string().trim().max(300).default(""),
  startAt: local,
  endAt: local.or(z.literal("")),
  direction: z.enum(["pickup", "drop"]),
  airport: z.string().trim().max(8),
  terminal: z.string().trim().max(40),
  packageKey: z.string().trim().max(10),
  passengers: z.coerce.number().int().min(1).max(100).nullable(),
  extra: z.record(z.string().max(60), z.string().trim().max(600)),
}).strict().refine((t) => !t.endAt || t.endAt >= t.startAt, { path: ["endAt"], message: "Must be after the start" });

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Add the customer's name").max(120),
  phone: z.string().trim().min(8, "Add a mobile number").max(20),
  email: z.string().trim().max(120).refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Check the email"),
  company: optText(120),
  address: optText(400),
  gstin: z.string().trim().toUpperCase().max(15).default(""),
  state: optText(40),
  stateCode: z.string().trim().max(2).default(""),
}).strict();

