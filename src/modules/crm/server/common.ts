import "server-only";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { ZodError } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { absoluteUrl } from "@/lib/utils";

export type Result<T = undefined> =
  | { ok: true; id?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const fail = (error: string, fieldErrors?: Record<string, string>): Result<never> => ({ ok: false, error, fieldErrors });

export function invalid(err: ZodError): Result<never> {
  const fieldErrors: Record<string, string> = {};
  for (const i of err.issues) fieldErrors[i.path.join(".")] ??= i.message;
  return { ok: false, error: "Please fix the highlighted fields", fieldErrors };
}

/** Next number in a document series, e.g. "TTB/26-27" → "TTB/26-27/0007". Gap-free per series. */
export async function nextNumber(series: string): Promise<string> {
  const { data, error } = await serviceClient().rpc("next_document_number", { p_series: series });
  if (error || data == null) throw new Error(`Could not number the document: ${error?.message ?? "no value"}`);
  return `${series}/${String(data).padStart(4, "0")}`;
}

/**
 * Hand a document number back when it was the last one issued in its series, so deleting a mistake leaves no gap.
 * An older number stays used.
 */
export async function releaseNumber(number: string | null | undefined) {
  const m = number?.match(/^(.+)\/(\d+)$/);
  if (!m) return;
  const seq = Number(m[2]);
  await serviceClient().from("document_counters").update({ last_value: seq - 1 }).eq("series", m[1]).eq("last_value", seq);
}

/**
 * Share links for customers. The prefix says which table the token belongs to:
 * i_ documents, r_ payments (receipts), v_ bookings (vouchers), q_ quotations.
 */
export type ShareKind = "i" | "r" | "v" | "q";
export const newShareToken = (kind: ShareKind) => `${kind}_${randomBytes(24).toString("base64url")}`;
export const shareUrl = (token: string) => absoluteUrl(`/api/d/${token}`);

export function refreshBooking(id: string | null | undefined) {
  if (id) revalidatePath(`/admin/bookings/${id}`);
}

/** Postgres errors raised by the CRM functions and constraints, in plain words. */
export function dbError(message: string | undefined, fallback: string) {
  const m = message ?? "";
  if (m.includes("bookings_no_vehicle_overlap") || m.includes("23P01")) return "That vehicle already has an overlapping trip.";
  if (m.includes("INVALID_TRANSITION")) return "That status change isn't allowed from the current status.";
  if (m.includes("VEHICLE_REQUIRED")) return "Add the vehicle (your own vehicle or the vendor's number plate) first.";
  if (m.includes("DRIVER_REQUIRED")) return "Add the driver's name first.";
  if (m.includes("DOCUMENT_LOCKED")) return m.split("DOCUMENT_LOCKED:")[1]?.trim() || "Issued documents can't be changed.";
  if (m.includes("PAYMENT_LOCKED")) return m.split("PAYMENT_LOCKED:")[1]?.trim() || "Payments can't be changed.";
  if (m.includes("bookings_km_order")) return "The closing kilometre reading must be more than the opening reading.";
  return fallback;
}

export const num = (v: unknown) => (v == null || v === "" ? 0 : Number(v));
