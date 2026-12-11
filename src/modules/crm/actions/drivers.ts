"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { audit } from "@/modules/admin/audit";
import { driverSchema } from "../driver-schema";
import { dbError, fail, invalid, refreshBooking, type Result } from "../server/common";
import { plate, priceRows } from "../vendor-schema";

const id = z.string().uuid();

const driverPaymentSchema = z.object({
  driverId: z.string().uuid("Choose the driver"),
  bookingId: id.nullable(),
  amount: z.coerce.number().positive("More than 0").max(10_000_000, "Too large"),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  mode: z.enum(["cash", "upi", "bank_transfer", "card", "cheque", "other"]),
  reference: z.string().trim().max(120).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict();

/** Money paid to one of our own drivers, for one trip or for a period. A payment for a trip counts in that trip's profit. */
export async function recordDriverPaymentAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("vendors");
  const p = driverPaymentSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: driver } = await db.from("drivers").select("id, vendor_id").eq("id", v.driverId).maybeSingle();
  if (!driver) return fail("Driver not found.", { driverId: "Choose the driver" });
  if (driver.vendor_id) return fail("This driver works for a vendor. Pay the vendor instead.", { driverId: "A vendor's driver" });
  if (v.bookingId) {
    const { data: b } = await db.from("bookings").select("id").eq("id", v.bookingId).maybeSingle();
    if (!b) return fail("Booking not found.", { bookingId: "Booking not found" });
  }
  const row = {
    driver_id: v.driverId, booking_id: v.bookingId, amount: v.amount, paid_on: v.paidOn, mode: v.mode,
    reference: v.reference || null, notes: v.notes || null, created_by: admin.email,
  };
  const { data, error } = await db.from("driver_payments").insert(row).select("id").single();
  if (error || !data) return fail("Could not save the driver payment.");
  await audit(admin, "driver_payment", "driver_payments", data.id, row);
  refreshBooking(v.bookingId);
  revalidatePath("/admin/driver-payments");
  return { ok: true, id: data.id };
}

/** Delete a payment to a driver entered by mistake. It comes off what they have been paid; the audit log keeps it. */
export async function deleteDriverPaymentAction(paymentId: string): Promise<Result> {
  const admin = await requireAdmin("vendors");
  if (!id.safeParse(paymentId).success) return fail("Invalid payment.");
  const db = serviceClient();
  const { data: p } = await db.from("driver_payments").select("booking_id, driver_id, amount, paid_on").eq("id", paymentId).maybeSingle();
  if (!p) return fail("This payment is already deleted.");
  const { error } = await db.from("driver_payments").delete().eq("id", paymentId);
  if (error) return fail(dbError(error.message, "Could not delete the payment."));
  await audit(admin, "delete", "driver_payments", paymentId, { driverId: p.driver_id, amount: p.amount, paidOn: p.paid_on, bookingId: p.booking_id });
  refreshBooking(p.booking_id);
  revalidatePath("/admin/driver-payments");
  return { ok: true };
}

/**
 * One Save for a driver: their details, the vehicles they usually drive and, for our own driver, what they charge us
 * for each vehicle. A driver's vehicles belong to the same owner as the driver: ours for our own driver, the vendor's
 * for a vendor's driver. A number plate we already have for that owner is linked, not added twice. Taking a vehicle
 * off the list only unlinks it, so it stays under Our vehicles or the vendor, and old trips keep it. Its prices from
 * this driver go.
 */
export async function saveDriverAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("vendors");
  const p = driverSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const { vehicles: cards, id: driverIdIn, ...fields } = p.data;
  const owner = fields.vendor_id;
  const db = serviceClient();

  if (owner) {
    const { data: vendor } = await db.from("vendors").select("id").eq("id", owner).maybeSingle();
    if (!vendor) return fail("That vendor is no longer saved. Choose another.", { vendor_id: "Choose again" });
  }

  // Our own vehicles are the owner's to add and change (Fleet). Others can save an own driver's details, not their vehicles.
  if (!owner && !can(admin.role, "fleet")) {
    const now = driverIdIn ? (await db.from("vehicles").select("id, registration_no, model_id, status").eq("driver_id", driverIdIn)).data ?? [] : [];
    const same = now.length === cards.length && cards.every((c) => now.some((r) =>
      r.id === c.id && r.registration_no === plate(c.registration_no) && r.model_id === c.model_id && r.status === c.status));
    if (!same) return fail("Only the owner can add or change our own vehicles.");
  }

  // Check every number plate before writing anything.
  const list = cards.map((c, i) => ({ id: c.id, plate: plate(c.registration_no), model_id: c.model_id, status: c.status, field: `vehicles.${i}.registration_no` }));
  if (list.length) {
    const ids = list.map((x) => x.id).filter((x): x is string => Boolean(x));
    const [{ data: byPlate }, { data: byId }] = await Promise.all([
      db.from("vehicles").select("id, registration_no, vendor_id").in("registration_no", list.map((x) => x.plate)),
      ids.length ? db.from("vehicles").select("id, vendor_id").in("id", ids) : Promise.resolve({ data: [] as { id: string; vendor_id: string | null }[] }),
    ]);
    const whose = (vendorId: string | null) => (!vendorId ? "Saved as one of our own vehicles" : owner ? "Saved under another vendor" : "Saved under a vendor");
    const claimed = new Set(ids);
    const fieldErrors: Record<string, string> = {};
    for (const x of list) {
      if (x.id) {
        const row = (byId ?? []).find((r) => r.id === x.id);
        if (!row) { fieldErrors[x.field] = "No longer saved. Remove it and add it again"; continue; }
        if ((row.vendor_id ?? null) !== owner) { fieldErrors[x.field] = whose(row.vendor_id); continue; }
      }
      const clash = (byPlate ?? []).find((r) => r.registration_no === x.plate);
      if (!clash || clash.id === x.id) continue;
      // A vehicle we already have for this owner: link it.
      if (!x.id && (clash.vendor_id ?? null) === owner && !claimed.has(clash.id)) { x.id = clash.id; claimed.add(clash.id); continue; }
      fieldErrors[x.field] = (clash.vendor_id ?? null) === owner ? "Another vehicle has this number plate" : whose(clash.vendor_id);
    }
    const n = Object.keys(fieldErrors).length;
    if (n) return fail(n === 1 ? "Check the number plate." : "Check the number plates.", fieldErrors);
  }

  const row = {
    full_name: fields.full_name, phone: fields.phone, license_no: fields.license_no.toUpperCase() || null, vendor_id: owner,
    is_active: fields.is_active, notes: fields.notes || null,
  };
  const saved = driverIdIn
    ? await db.from("drivers").update(row).eq("id", driverIdIn).select("id").single()
    : await db.from("drivers").insert(row).select("id").single();
  if (saved.error || !saved.data) return fail("Could not save the driver.");
  const driverId = saved.data.id as string;

  // Vehicles taken off this driver stay where they are, without a usual driver.
  const keep = list.map((x) => x.id).filter((x): x is string => Boolean(x));
  const unlink = db.from("vehicles").update({ driver_id: null }).eq("driver_id", driverId);
  const { error: unlinkError } = keep.length ? await unlink.not("id", "in", `(${keep.join(",")})`) : await unlink;
  if (unlinkError) return fail("Saved the driver, but not the vehicle list. Try again.");
  for (const x of list) {
    const data = { registration_no: x.plate, model_id: x.model_id, status: x.status, driver_id: driverId };
    if (x.id) {
      const res = await (owner ? db.from("vehicles").update(data).eq("id", x.id).eq("vendor_id", owner) : db.from("vehicles").update(data).eq("id", x.id).is("vendor_id", null));
      if (res.error) return fail(`Saved the driver, but not vehicle ${x.plate}. Try again.`);
    } else {
      const res = await db.from("vehicles").insert({ ...data, vendor_id: owner }).select("id").single();
      if (res.error || !res.data) return fail(`Saved the driver, but not vehicle ${x.plate}. Try again.`);
      x.id = res.data.id as string;
    }
  }

  // What our own driver charges for each vehicle, like a vendor's prices. A vendor's driver goes by the vendor's
  // prices, so they keep none.
  const rates = owner ? [] : list.flatMap((x, i) => priceRows(cards[i]!).map((r) => ({ id: r.id, row: { ...r.row, driver_id: driverId, vehicle_id: x.id! } })));
  if (!(await saveDriverRates(driverId, list.map((x) => x.id!), rates))) return fail("Saved the driver and vehicles, but not the prices. Try again.");

  await audit(admin, driverIdIn ? "update" : "create", "drivers", driverId, { name: fields.full_name, vendor: owner, vehicles: list.map((x) => x.plate), prices: rates.length });
  revalidatePath("/admin/drivers");
  revalidatePath(`/admin/drivers/${driverId}`);
  return { ok: true, id: driverId };
}

/**
 * Replace a driver's prices with `rates`: rows they no longer have go, kept ones are updated, new ones added. A vehicle
 * that just moved to this driver leaves its prices from the previous driver behind. False when something failed.
 */
async function saveDriverRates(driverId: string, vehicleIds: string[], rates: { id: string | null; row: Record<string, unknown> }[]) {
  const db = serviceClient();
  const { data: old, error } = await db.from("driver_rates").select("id").eq("driver_id", driverId);
  // A failed read only stops the save when prices were typed in, so a driver without prices can always be saved.
  if (error) return rates.length === 0;
  const oldIds = new Set((old ?? []).map((r) => r.id as string));
  const kept = new Set(rates.map((r) => r.id).filter((x): x is string => Boolean(x && oldIds.has(x))));
  const gone = [...oldIds].filter((x) => !kept.has(x));
  if (gone.length && (await db.from("driver_rates").delete().in("id", gone)).error) return false;
  if (vehicleIds.length && (await db.from("driver_rates").delete().in("vehicle_id", vehicleIds).neq("driver_id", driverId)).error) return false;
  for (const r of rates) {
    const res = r.id && kept.has(r.id)
      ? await db.from("driver_rates").update(r.row).eq("id", r.id).eq("driver_id", driverId)
      : await db.from("driver_rates").insert(r.row);
    if (res.error) return false;
  }
  return true;
}
