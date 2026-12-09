import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import type { Permission } from "@/modules/auth/permissions";
import { imagesIn } from "./media-cleanup";

/*
 * What else a delete takes with it, in a sentence for the confirm pop-up ("Its 3 bookings are deleted too"). Every
 * record can be deleted (the owner's call, 2026-12-08); this only says what goes with it. The deletes themselves are
 * in purge.ts. Each function returns null when nothing else is affected, or when the count couldn't be read.
 */

type Db = ReturnType<typeof serviceClient>;

/** How many rows of a table point at the given ids through a column, or null when the table couldn't be read. */
export async function countWhere(db: Db, table: string, column: string, ids: string | string[]): Promise<number | null> {
  const list = Array.isArray(ids) ? ids : [ids];
  if (!list.length) return 0;
  const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).in(column, list);
  return error ? null : count ?? 0;
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
/** "a, b and c" */
const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] ?? "");

/** Issued documents and payments that go with a booking, with a reminder to keep the PDFs needed for GST. */
export async function bookingImpact(bookingId: string): Promise<string | null> {
  const db = serviceClient();
  const [docs, payments, vendorPaid, driverPaid] = await Promise.all([
    db.from("documents").select("id", { count: "exact", head: true }).eq("booking_id", bookingId).neq("status", "draft"),
    countWhere(db, "payments", "booking_id", bookingId),
    countWhere(db, "vendor_payments", "booking_id", bookingId),
    countWhere(db, "driver_payments", "booking_id", bookingId),
  ]);
  const parts = [
    docs.count ? n(docs.count, "issued document") : "",
    payments ? n(payments, "customer payment") : "",
    vendorPaid ? n(vendorPaid, "vendor payment") : "",
    driverPaid ? n(driverPaid, "driver payment") : "",
  ].filter(Boolean);
  if (!parts.length) return null;
  return `It has ${list(parts)} on record, and they go with it. Download any invoice or receipt PDFs you need for your GST records first.`;
}

export async function vehicleTypeImpact(modelId: string): Promise<string | null> {
  const trips = await countWhere(serviceClient(), "bookings", "model_id", modelId);
  if (!trips) return null;
  return `It's on ${n(trips, "booking")}. ${trips === 1 ? "That booking is" : "Those bookings are"} deleted too, with their invoices and payments. To keep them, set Availability to Hidden from the website instead.`;
}

export async function categoryImpact(categoryId: string): Promise<string | null> {
  const db = serviceClient();
  const { data } = await db.from("vehicle_models").select("id").eq("category_id", categoryId);
  const ids = (data ?? []).map((m) => m.id as string);
  if (!ids.length) return null;
  const trips = (await countWhere(db, "bookings", "model_id", ids)) ?? 0;
  return `Its ${n(ids.length, "vehicle")} ${ids.length === 1 ? "is" : "are"} deleted too, with photos and prices${trips ? `, and the ${n(trips, "booking")} on them with their invoices and payments` : ""}.`;
}

/** The vendor's payments and their drivers' payments, or null when they couldn't be read. */
async function vendorPayments(db: Db, vendorId: string): Promise<number | null> {
  const { data: drivers, error } = await db.from("drivers").select("id").eq("vendor_id", vendorId);
  if (error) return null;
  const [own, theirDrivers] = await Promise.all([
    countWhere(db, "vendor_payments", "vendor_id", vendorId),
    countWhere(db, "driver_payments", "driver_id", drivers.map((d) => d.id as string)),
  ]);
  return own === null || theirDrivers === null ? null : own + theirDrivers;
}

/** Why staff can't delete a vendor or driver who has been paid: deleting payment history is the owner's call. */
export const OWNER_ONLY = {
  vendor: "This vendor has payments on record. Only the owner can delete them.",
  driver: "This driver has payments on record. Only the owner can delete them.",
};

/** A count that couldn't be read counts as yes. */
export async function vendorHasPayments(vendorId: string): Promise<boolean> {
  return (await vendorPayments(serviceClient(), vendorId)) !== 0;
}

export async function driverHasPayments(driverId: string): Promise<boolean> {
  return (await countWhere(serviceClient(), "driver_payments", "driver_id", driverId)) !== 0;
}

export async function vendorImpact(vendorId: string): Promise<string | null> {
  const db = serviceClient();
  const [trips, payments, drivers, vehicles] = await Promise.all([
    countWhere(db, "bookings", "vendor_id", vendorId),
    vendorPayments(db, vendorId),
    countWhere(db, "drivers", "vendor_id", vendorId),
    countWhere(db, "vehicles", "vendor_id", vendorId),
  ]);
  const gone = [payments ? n(payments, "payment") : "", drivers ? n(drivers, "driver") : "", vehicles ? n(vehicles, "vehicle") : ""].filter(Boolean);
  const parts = [
    trips ? `Their ${n(trips, "trip")} ${trips === 1 ? "stays" : "stay"}, without a vendor.` : "",
    gone.length ? `Their ${list(gone)} ${gone.length === 1 && !/s$/.test(gone[0]!) ? "is" : "are"} deleted.` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

export async function driverImpact(driverId: string): Promise<string | null> {
  const db = serviceClient();
  const [trips, payments] = await Promise.all([
    countWhere(db, "bookings", "driver_id", driverId),
    countWhere(db, "driver_payments", "driver_id", driverId),
  ]);
  const parts = [
    trips ? `Their ${n(trips, "trip")} ${trips === 1 ? "stays" : "stay"} and ${trips === 1 ? "keeps" : "keep"} the driver's name.` : "",
    payments ? `${payments === 1 ? "The 1 payment" : `The ${payments} payments`} made to them ${payments === 1 ? "is" : "are"} deleted.` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

export async function plateImpact(vehicleId: string): Promise<string | null> {
  const trips = await countWhere(serviceClient(), "bookings", "vehicle_id", vehicleId);
  return trips ? `It's on ${n(trips, "trip")}, which ${trips === 1 ? "stays" : "stay"} without this vehicle.` : null;
}

export async function customerImpact(leadId: string): Promise<string | null> {
  const db = serviceClient();
  const [{ data: bookings }, enquiries] = await Promise.all([
    db.from("bookings").select("id").eq("lead_id", leadId),
    countWhere(db, "enquiries", "lead_id", leadId),
  ]);
  const ids = (bookings ?? []).map((b) => b.id as string);
  const [issued, payments] = ids.length
    ? await Promise.all([
      db.from("documents").select("id", { count: "exact", head: true }).in("booking_id", ids).neq("status", "draft").then((r) => r.count),
      countWhere(db, "payments", "booking_id", ids),
    ])
    : [0, 0];
  const parts = [
    ids.length ? n(ids.length, "booking") : "",
    issued ? n(issued, "issued document") : "",
    payments ? n(payments, "payment") : "",
    enquiries ? n(enquiries, "enquiry", "enquiries") : "",
  ].filter(Boolean);
  return parts.length ? `Their ${list(parts)} ${parts.length === 1 && /^1 /.test(parts[0]!) ? "is" : "are"} deleted too.` : null;
}

export async function enquiryImpact(enquiryId: string): Promise<string | null> {
  const booked = await countWhere(serviceClient(), "bookings", "enquiry_id", enquiryId);
  return booked ? `${booked === 1 ? "A booking was" : `${booked} bookings were`} made from it and ${booked === 1 ? "stays" : "stay"}, with ${booked === 1 ? "its" : "their"} quotation, invoices and payments.` : null;
}

/** A customer payment shown on an issued invoice: the invoice stays as it is. */
export async function paymentImpact(paymentId: string): Promise<string | null> {
  const db = serviceClient();
  const { data: p } = await db.from("payments").select("document_id").eq("id", paymentId).maybeSingle();
  if (!p?.document_id) return null;
  const { data: doc } = await db.from("documents").select("number, status").eq("id", p.document_id).maybeSingle();
  return doc?.status === "issued" ? `It is on invoice ${doc.number}, which stays as issued. If that invoice is wrong, raise a credit note for it.` : null;
}

export async function airportImpact(airportId: string): Promise<string | null> {
  const prices = await countWhere(serviceClient(), "airport_fares", "airport_id", airportId);
  return prices ? `Its ${n(prices, "saved price")} ${prices === 1 ? "goes" : "go"} too. Trips already booked to it stay as they are.` : null;
}

export async function staffImpact(staffId: string): Promise<string | null> {
  const db = serviceClient();
  const [enquiries, tasks] = await Promise.all([
    countWhere(db, "enquiries", "assigned_to", staffId),
    countWhere(db, "tasks", "assigned_to", staffId),
  ]);
  const parts = [enquiries ? n(enquiries, "enquiry", "enquiries") : "", tasks ? n(tasks, "task") : ""].filter(Boolean);
  if (!parts.length) return null;
  return `The ${list(parts)} assigned to them ${parts.length === 1 && /^1 /.test(parts[0]!) ? "stays" : "stay"}, with no one assigned.`;
}

export type DeleteCheckDef = {
  perm: Permission;
  impact: (id: string) => Promise<string | null>;
  /** Records only the owner may delete, with the reason staff see instead. */
  ownerOnly?: { when: (id: string) => Promise<boolean>; message: string };
};

/**
 * The delete pop-ups that say what else goes, keyed like the lists and pages that ask: resource keys ("vendors",
 * "fleet-units") and the CRM lists ("bookings"). `perm` is who may ask.
 */
export const DELETE_CHECKS: Record<string, DeleteCheckDef> = {
  bookings: { perm: "system", impact: bookingImpact },
  customers: { perm: "system", impact: customerImpact },
  enquiries: { perm: "system", impact: enquiryImpact },
  payments: { perm: "billing", impact: paymentImpact },
  vendors: { perm: "vendors", impact: vendorImpact, ownerOnly: { when: vendorHasPayments, message: OWNER_ONLY.vendor } },
  drivers: { perm: "vendors", impact: driverImpact, ownerOnly: { when: driverHasPayments, message: OWNER_ONLY.driver } },
  categories: { perm: "fleet", impact: categoryImpact },
  vehicles: { perm: "fleet", impact: vehicleTypeImpact },
  "fleet-units": { perm: "fleet", impact: plateImpact },
  airports: { perm: "pricing", impact: airportImpact },
};

/**
 * Website pages that only exist for one category or vehicle type (they have no address of their own), deleted with it.
 * Returns the images they showed, or null when they couldn't be read or deleted.
 */
export async function deleteAttachedPages(column: "category_id" | "model_id", id: string): Promise<{ images: Set<string>; count: number } | null> {
  const db = serviceClient();
  const type = column === "category_id" ? "vehicle_category" : "vehicle";
  const { data, error } = await db.from("pages").select("*, sections:page_sections(data), faqs(answer)").eq(column, id).eq("type", type);
  if (error) return null;
  if (!data.length) return { images: new Set(), count: 0 };
  const { error: deleteError } = await db.from("pages").delete().in("id", data.map((p) => p.id as string));
  if (deleteError) return null;
  return { images: imagesIn(data), count: data.length };
}
