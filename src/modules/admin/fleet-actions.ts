"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { audit } from "@/modules/admin/audit";
import { deleteUnusedImages, imagesIn } from "@/modules/admin/media-cleanup";
import { purgeVehicleType } from "@/modules/admin/purge";
import { revalidateContent } from "@/modules/admin/revalidate";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { fail, invalid, type Result } from "@/modules/crm/server/common";
import { todayIST } from "@/modules/crm/shared";
import { airportPricesSchema, fleetSchema, packageLabel, plate, slugify } from "./fleet-schema";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/** A web address no other vehicle uses: the name, then -2, -3… */
async function freeSlug(name: string, except: string | null) {
  const base = slugify(name);
  const { data } = await serviceClient().from("vehicle_models").select("id, slug").like("slug", `${base}%`);
  const taken = new Set(((data ?? []) as any[]).filter((r) => r.id !== except).map((r) => r.slug as string));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * One Save for a vehicle type on the website: details, photos, our own number plates and the prices for every kind
 * of trip. Prices are edited in place on the rows the website uses now; a cleared price switches its row off,
 * so the history stays. New prices start today.
 */
export async function saveFleetVehicleAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("fleet");
  const p = fleetSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const pricing = can(admin.role, "pricing");

  // Number plates are unique across our own and every vendor's vehicles: check before writing anything.
  const plates = v.plates.map((x, i) => ({ ...x, reg: plate(x.registration_no), field: `plates.${i}.registration_no` }));
  if (plates.length) {
    const { data: clash } = await db.from("vehicles").select("id, registration_no, vendor_id, model_id").in("registration_no", plates.map((x) => x.reg));
    const claimed = new Set(plates.map((x) => x.id).filter(Boolean));
    const fieldErrors: Record<string, string> = {};
    for (const c of (clash ?? []) as any[]) {
      const x = plates.find((y) => y.reg === c.registration_no);
      if (!x || x.id === c.id) continue;
      // Already saved on this vehicle type (saved twice without reloading): update that row instead of adding a copy.
      if (v.id && !c.vendor_id && c.model_id === v.id && !x.id && !claimed.has(c.id)) { x.id = c.id; claimed.add(c.id); continue; }
      fieldErrors[x.field] = c.vendor_id ? "Saved under a vendor" : "Already one of our vehicles";
    }
    if (Object.keys(fieldErrors).length) return fail("A number plate is already saved.", fieldErrors);
  }

  // 1. The vehicle type.
  const fields = {
    name: v.name, page_heading: v.page_heading || null, category_id: v.category_id, seats: v.seats, availability: v.availability, is_ac: v.is_ac, is_luxury: v.is_luxury,
    seating_layout: v.seating_layout || null, description: v.description || null, amenities: v.amenities, inclusions: v.inclusions, exclusions: v.exclusions,
  };
  let saved = v.id;
  if (saved) {
    const { error } = await db.from("vehicle_models").update(fields).eq("id", saved);
    if (error) return fail("Could not save the vehicle.");
  } else {
    const { data: last } = await db.from("vehicle_models").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("vehicle_models")
      .insert({ ...fields, slug: await freeSlug(v.name, null), sort_order: Number(last?.sort_order ?? 0) + 1 }).select("id").single();
    if (error || !data) return fail("Could not save the vehicle.");
    saved = data.id as string;
  }
  const modelId: string = saved;

  // 2. Photos, in the order shown; the first one is the cover.
  const { data: oldPhotos } = await db.from("vehicle_images").select("id, url").eq("model_id", modelId);
  const keepPhotos = new Set(v.photos.map((x) => x.id).filter(Boolean));
  const gone = ((oldPhotos ?? []) as any[]).filter((x) => !keepPhotos.has(x.id));
  if (gone.length) {
    const { error } = await db.from("vehicle_images").delete().in("id", gone.map((x) => x.id as string));
    // Removed photos go from Cloudinary too, once the response is sent.
    if (!error) after(() => deleteUnusedImages(imagesIn(gone.map((x) => x.url))));
  }
  for (const [i, x] of v.photos.entries()) {
    const row = { view: x.view, alt: x.alt, sort_order: i };
    const res = x.id
      ? await db.from("vehicle_images").update(row).eq("id", x.id).eq("model_id", modelId)
      : await db.from("vehicle_images").insert({ ...row, model_id: modelId, url: x.url, width: x.width, height: x.height });
    if (res.error) return fail("Saved the vehicle, but not all photos. Try again.");
  }

  // 3. Our own number plates of this type. Plates used on a trip are kept as "not used any more" instead of removed.
  const { data: oldPlates } = await db.from("vehicles").select("id").eq("model_id", modelId).is("vendor_id", null);
  const keepPlates = new Set(plates.map((x) => x.id).filter(Boolean));
  const gonePlates = ((oldPlates ?? []) as any[]).map((x) => x.id as string).filter((x) => !keepPlates.has(x));
  if (gonePlates.length) {
    const { data: used } = await db.from("bookings").select("vehicle_id").in("vehicle_id", gonePlates);
    const usedIds = new Set(((used ?? []) as any[]).map((u) => u.vehicle_id as string));
    const retire = gonePlates.filter((x) => usedIds.has(x));
    const remove = gonePlates.filter((x) => !usedIds.has(x));
    if (retire.length) await db.from("vehicles").update({ status: "retired" }).in("id", retire);
    if (remove.length) await db.from("vehicles").delete().in("id", remove);
  }
  for (const x of plates) {
    const row = { registration_no: x.reg, model_id: modelId, status: x.status };
    const res = x.id ? await db.from("vehicles").update(row).eq("id", x.id).is("vendor_id", null) : await db.from("vehicles").insert(row);
    if (res.error) return fail(`Saved the vehicle, but not number plate ${x.reg}. Try again.`);
  }

  // 4. Website prices (owner only).
  if (pricing) {
    const today = todayIST();
    const tax = v.tax_percent ?? 0;
    const off = { is_active: false };
    const fresh = { model_id: modelId, tax_percent: tax, effective_from: today, is_active: true };
    const write = async (table: string, rowId: string | null, price: number | null, row: Record<string, unknown>) => {
      if (rowId) return db.from(table).update(price ? { ...row, tax_percent: tax, is_active: true } : off).eq("id", rowId).eq("model_id", modelId);
      return price ? db.from(table).insert({ ...fresh, ...row }) : { error: null };
    };
    const rt = v.round_trip;
    const results = [
      await write("fare_rules", rt.id, rt.per_km, {
        trip_type: "round_trip", per_km: rt.per_km, min_km_per_day: rt.min_km_per_day ?? 0, driver_allowance_per_day: rt.driver_allowance_per_day ?? 0, night_allowance: rt.night_allowance ?? 0,
      }),
    ];

    // Hour-based packages: rows taken off the form are switched off.
    const { data: oldLocal } = await db.from("local_packages").select("id").eq("model_id", modelId).eq("is_active", true);
    const keepLocal = new Set(v.local.map((x) => x.id).filter(Boolean));
    const goneLocal = ((oldLocal ?? []) as any[]).map((x) => x.id as string).filter((x) => !keepLocal.has(x));
    if (goneLocal.length) results.push(await db.from("local_packages").update(off).in("id", goneLocal).eq("model_id", modelId));
    for (const [i, x] of v.local.entries()) {
      results.push(await write("local_packages", x.id, x.price, x.price ? {
        label: packageLabel(x.hours!, x.km!), hours: x.hours, km: x.km, price: x.price, extra_km_rate: x.extra_km_rate, extra_hour_rate: x.extra_hour_rate, sort_order: i,
      } : {}));
    }

    if (results.some((r) => r.error)) return fail("Saved the vehicle, but not all prices. Try again.");
  }

  await audit(admin, v.id ? "update" : "create", "vehicle_models", modelId, { name: v.name, photos: v.photos.length, plates: plates.length });
  revalidateContent(["fleet", "pricing", "home"]);
  revalidatePath("/admin/fleet");
  revalidatePath(`/admin/fleet/${modelId}`);
  return { ok: true, id: modelId };
}

/**
 * Delete a vehicle type nothing uses yet: no booking, quotation or enquiry names it and no vendor has one. Its photos,
 * prices, our own number plates and its website page go with it, and the photos leave Cloudinary.
 */
export async function deleteFleetVehicleAction(modelId: string): Promise<Result> {
  const admin = await requireAdmin("fleet");
  if (!/^[0-9a-f-]{36}$/i.test(modelId)) return fail("Invalid vehicle.");
  const { data: model } = await serviceClient().from("vehicle_models").select("name, slug").eq("id", modelId).maybeSingle();
  if (!model) return fail("This vehicle is already deleted.");
  // Its bookings (with their invoices and payments), number plates, photos, prices and website page go with it.
  const purged = await purgeVehicleType(modelId);
  if (purged.error) return fail(purged.error);
  await audit(admin, "delete", "vehicle_models", modelId, { name: model.name, slug: model.slug });
  revalidateContent(["fleet", "pricing", "home", ...(purged.pages ? ["pages"] : [])], [`/vehicles/${model.slug}`, "/fleet", "/sitemap.xml"]);
  revalidatePath("/admin", "layout");
  if (purged.images.size) after(() => deleteUnusedImages(purged.images));
  return { ok: true };
}

/**
 * One airport's km ranges and every vehicle's price for each, saved together. Each price is a pickup and a drop row
 * with the same amount. Prices are edited in place, a cleared price or removed range switches its rows off, and new
 * prices start today.
 */
export async function saveAirportPricesAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("pricing");
  const p = airportPricesSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const db = serviceClient();
  const { data: airport } = await db.from("airports").select("id, code").eq("id", v.airport_id).maybeSingle();
  if (!airport) return fail("Airport not found.");
  const tax = v.tax_percent ?? 0;
  type Want = { model_id: string; direction: "pickup" | "drop"; included_km: number; price: number };
  const want = new Map<string, Want>();
  v.ranges.forEach((km, c) => {
    if (km == null) return;
    for (const r of v.rows) {
      const price = r.prices[c];
      if (price) for (const direction of ["pickup", "drop"] as const) want.set(`${r.model_id}|${direction}|${km}`, { model_id: r.model_id, direction, included_km: km, price });
    }
  });
  const { data: saved, error: loadError } = await db.from("airport_fares").select("id, model_id, direction, included_km, price, tax_percent, extra_km_rate")
    .eq("airport_id", v.airport_id).eq("is_active", true);
  if (loadError) return fail("Could not load the saved prices. Try again.");
  const kept = new Set<string>();
  const off: string[] = [];
  for (const row of (saved ?? []) as { id: string; model_id: string; direction: string; included_km: number; price: number; tax_percent: number; extra_km_rate: number | null }[]) {
    const key = `${row.model_id}|${row.direction}|${Number(row.included_km)}`;
    const w = want.get(key);
    if (!w || kept.has(key)) { off.push(row.id); continue; }
    kept.add(key);
    if (Number(row.price) === w.price && Number(row.tax_percent) === tax && row.extra_km_rate == null) continue;
    const { error } = await db.from("airport_fares").update({ price: w.price, tax_percent: tax, extra_km_rate: null }).eq("id", row.id);
    if (error) return fail("Some prices were not saved. Try again.");
  }
  const fresh = [...want.entries()].filter(([key]) => !kept.has(key))
    .map(([, w]) => ({ ...w, airport_id: v.airport_id, extra_km_rate: null, tax_percent: tax, effective_from: todayIST(), is_active: true }));
  if (fresh.length) {
    const { error } = await db.from("airport_fares").insert(fresh);
    if (error) return fail("Some prices were not saved. Try again.");
  }
  if (off.length) {
    const { error } = await db.from("airport_fares").update({ is_active: false }).in("id", off).eq("airport_id", v.airport_id);
    if (error) return fail("Some cleared prices are still on. Try again.");
  }
  await audit(admin, "update", "airport_fares", v.airport_id, { airport: airport.code, ranges: v.ranges.filter((x) => x != null), prices: want.size / 2 });
  revalidateContent(["pricing"]);
  revalidatePath("/admin/airport-pricing");
  return { ok: true };
}
