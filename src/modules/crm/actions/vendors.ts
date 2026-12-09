"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { OWNER_ONLY, vendorHasPayments } from "@/modules/admin/in-use";
import { purgeVendor } from "@/modules/admin/purge";
import { can } from "@/modules/auth/permissions";
import { deleteUnusedImages, droppedImages } from "@/modules/admin/media-cleanup";
import { plate, rateRows, vendorSchema } from "../vendor-schema";
import { fail, invalid, type Result } from "../server/common";

/**
 * One Save for a vendor: their details and, per vehicle type, the number plates, photos and prices for every kind of trip.
 * Vehicles that were removed but already used on a trip are kept as retired, so old bookings still show the number plate.
 */
export async function saveVendorAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("vendors");
  const p = vendorSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const { fleet, id: vendorIdIn, ...fields } = p.data;
  const db = serviceClient();

  // Every number plate, with the field it came from for error messages.
  const vehicles = fleet.flatMap((item, i) => item.vehicles.map((x, j) => ({
    id: x.id, plate: plate(x.registration_no), model_id: item.model_id, status: x.status, field: `fleet.${i}.vehicles.${j}.registration_no`,
  })));

  // Number plates are unique across our own and every vendor's vehicles: check before writing anything.
  if (vehicles.length) {
    const { data: clash } = await db.from("vehicles").select("id, registration_no, vendor_id").in("registration_no", vehicles.map((x) => x.plate));
    const claimed = new Set(vehicles.map((x) => x.id).filter(Boolean));
    const fieldErrors: Record<string, string> = {};
    for (const c of clash ?? []) {
      const v = vehicles.find((x) => x.plate === c.registration_no);
      if (!v || v.id === c.id) continue;
      // Already saved for this vendor (saved twice without reloading): update that row instead of adding a copy.
      if (vendorIdIn && c.vendor_id === vendorIdIn && !v.id && !claimed.has(c.id)) { v.id = c.id; claimed.add(c.id); continue; }
      fieldErrors[v.field] = c.vendor_id === vendorIdIn ? "Already on another vehicle of this vendor" : c.vendor_id ? "Saved under another vendor" : "Saved as one of our own vehicles";
    }
    const n = Object.keys(fieldErrors).length;
    if (n) return fail(n === 1 ? "That number plate is already saved." : "These number plates are already saved.", fieldErrors);
  }

  const row = {
    ...fields, email: fields.email || null, contact_person: fields.contact_person || null, phone: fields.phone || null, whatsapp: fields.whatsapp || null,
    city: fields.city || null, address: fields.address || null, gstin: fields.gstin || null, pan: fields.pan || null,
    bank_details: fields.bank_details || null, upi_id: fields.upi_id || null, notes: fields.notes || null,
  };
  const saved = vendorIdIn
    ? await db.from("vendors").update(row).eq("id", vendorIdIn).select("id").single()
    : await db.from("vendors").insert(row).select("id").single();
  if (saved.error || !saved.data) return fail("Could not save the vendor.");
  const vendorId = saved.data.id as string;

  // Vehicles: update kept rows, add new ones, remove (or retire, if used on a trip) the ones taken off the list.
  const { data: oldVehicles } = await db.from("vehicles").select("id").eq("vendor_id", vendorId);
  const keep = new Set(vehicles.map((x) => x.id).filter(Boolean));
  const gone = (oldVehicles ?? []).map((x) => x.id as string).filter((x) => !keep.has(x));
  if (gone.length) {
    const { data: used } = await db.from("bookings").select("vehicle_id").in("vehicle_id", gone);
    const usedIds = new Set((used ?? []).map((u) => u.vehicle_id as string));
    const retire = gone.filter((x) => usedIds.has(x));
    const remove = gone.filter((x) => !usedIds.has(x));
    if (retire.length) await db.from("vehicles").update({ status: "retired" }).in("id", retire);
    if (remove.length) await db.from("vehicles").delete().in("id", remove);
  }
  for (const v of vehicles) {
    const data = { registration_no: v.plate, model_id: v.model_id, status: v.status };
    const res = v.id
      ? await db.from("vehicles").update(data).eq("id", v.id).eq("vendor_id", vendorId)
      : await db.from("vehicles").insert({ ...data, vendor_id: vendorId });
    if (res.error) return fail(`Saved the vendor, but not vehicle ${v.plate}. Try again.`);
  }

  // Prices: replace the vendor's rate rows with the ones on the cards, reusing ids where a trip was already priced.
  const rates = rateRows(fleet);
  const { data: oldRates } = await db.from("vendor_rates").select("id").eq("vendor_id", vendorId);
  const keepRates = new Set(rates.map((r) => r.id).filter(Boolean));
  const goneRates = (oldRates ?? []).map((r) => r.id as string).filter((x) => !keepRates.has(x));
  if (goneRates.length) await db.from("vendor_rates").delete().in("id", goneRates);
  for (const r of rates) {
    const res = r.id
      ? await db.from("vendor_rates").update(r.row).eq("id", r.id).eq("vendor_id", vendorId)
      : await db.from("vendor_rates").insert({ ...r.row, vendor_id: vendorId });
    if (res.error) return fail("Saved the vendor and vehicles, but not all prices. Try again.");
  }

  // Photos: one row per vehicle type that has any.
  const { data: oldPhotos } = await db.from("vendor_models").select("cover_url, photos").eq("vendor_id", vendorId);
  const withPhotos = fleet.filter((x) => x.cover || x.photos.length);
  const stale = db.from("vendor_models").delete().eq("vendor_id", vendorId);
  const { error: staleError } = withPhotos.length ? await stale.not("model_id", "in", `(${withPhotos.map((x) => x.model_id).join(",")})`) : await stale;
  const { error: photoError } = withPhotos.length
    ? await db.from("vendor_models").upsert(withPhotos.map((x) => ({ vendor_id: vendorId, model_id: x.model_id, cover_url: x.cover || null, photos: x.photos })), { onConflict: "vendor_id,model_id" })
    : { error: null };
  if (staleError || photoError) return fail("Saved the vendor, vehicles and prices, but not the photos. Try again.");
  // Photos taken off the cards go from Cloudinary too, once the response is sent.
  const dropped = droppedImages(oldPhotos, withPhotos.map((x) => [x.cover, x.photos]));
  if (dropped.length) after(() => deleteUnusedImages(dropped));

  await audit(admin, vendorIdIn ? "update" : "create", "vendors", vendorId, {
    name: fields.name, vehicleTypes: fleet.length, vehicles: vehicles.length, prices: rates.length,
  });
  revalidatePath("/admin/vendors");
  revalidatePath(`/admin/vendors/${vendorId}`);
  return { ok: true, id: vendorId };
}

/**
 * Delete a vendor who never had a trip or a payment with us. Their vehicles, drivers, prices and photos go with them,
 * and the photos leave Cloudinary. A vendor with history stays: switch off Active instead.
 */
export async function deleteVendorAction(vendorId: string): Promise<Result> {
  const admin = await requireAdmin("vendors");
  if (!/^[0-9a-f-]{36}$/i.test(vendorId)) return fail("Invalid vendor.");
  const { data: vendor } = await serviceClient().from("vendors").select("id, name").eq("id", vendorId).maybeSingle();
  if (!vendor) return fail("This vendor is already deleted.");
  if (!can(admin.role, "system") && (await vendorHasPayments(vendorId))) return fail(OWNER_ONLY.vendor);
  // Their payments, drivers, vehicles, prices and photos go with them. Their trips stay, without a vendor.
  const purged = await purgeVendor(vendorId);
  if (purged.error) return fail(purged.error);
  await audit(admin, "delete", "vendors", vendorId, { name: vendor.name });
  revalidatePath("/admin", "layout");
  if (purged.images.size) after(() => deleteUnusedImages(purged.images));
  return { ok: true };
}

/** Check a photo the browser uploaded to Cloudinary for a vendor's vehicle, and return the address to save. */
export async function verifyVendorPhotoAction(raw: unknown): Promise<Result<{ url: string }>> {
  const admin = await requireAdmin("vendors");
  const { verifyUploadResult } = await import("@/modules/admin/cloudinary");
  const media = verifyUploadResult(raw);
  if (!media || !media.folder.endsWith("/vendors")) return fail("The photo could not be checked. Upload it again.");
  // Listed with the other uploads, so the daily sweep deletes it if the vendor is never saved with it.
  const { error } = await serviceClient().from("media_assets").upsert(media, { onConflict: "public_id" });
  if (error) console.error("vendor photo not listed in media_assets", error.message);
  await audit(admin, "upload", "media_assets", null, { public_id: media.public_id });
  return { ok: true, data: { url: media.url } };
}
