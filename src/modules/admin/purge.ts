import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { deleteAttachedPages } from "./in-use";
import { imagesIn } from "./media-cleanup";

/*
 * Delete a record with everything that only exists for it, in an order the database accepts: payments before the
 * invoices that show them, credit and debit notes before the invoice they correct, children before parents. Links
 * from records that stay (a booking's vendor, driver or number plate) are cleared by the database itself.
 * Each function returns an error message, or null once it's done.
 */

type Step = () => PromiseLike<{ error: { message: string } | null }>;

async function run(steps: Step[], failure: string): Promise<string | null> {
  for (const step of steps) {
    const { error } = await step();
    if (error) {
      console.error(failure, error.message);
      return failure;
    }
  }
  return null;
}

/** A booking with its invoices and other documents, payments, vendor and driver payments, quotation and tasks. */
export async function purgeBooking(bookingId: string): Promise<string | null> {
  const db = serviceClient();
  const { data: b, error } = await db.from("bookings").select("quotation_id").eq("id", bookingId).maybeSingle();
  if (error) return "Could not delete the booking. Try again.";
  if (!b) return null;
  return run([
    () => db.from("payments").delete().eq("booking_id", bookingId),
    () => db.from("documents").delete().eq("booking_id", bookingId).not("parent_id", "is", null),
    () => db.from("documents").delete().eq("booking_id", bookingId),
    () => db.from("vendor_payments").delete().eq("booking_id", bookingId),
    () => db.from("driver_payments").delete().eq("booking_id", bookingId),
    () => db.from("bookings").update({ quotation_id: null }).eq("id", bookingId),
    () => db.from("quotations").delete().eq("booking_id", bookingId),
    ...(b.quotation_id ? [() => db.from("quotations").delete().eq("id", b.quotation_id as string)] : []),
    // Passengers, extra charges, history and tasks go with it; its emails stay in Email logs.
    () => db.from("bookings").delete().eq("id", bookingId),
  ], "Could not delete the booking. Try again.");
}

/** A customer with every booking (as above), enquiry, quotation and follow-up task of theirs. */
export async function purgeCustomer(leadId: string): Promise<string | null> {
  const db = serviceClient();
  const [bookings, enquiries] = await Promise.all([
    db.from("bookings").select("id").eq("lead_id", leadId),
    db.from("enquiries").select("id").eq("lead_id", leadId),
  ]);
  if (bookings.error || enquiries.error) return "Could not delete the customer. Try again.";
  for (const b of bookings.data) {
    const failed = await purgeBooking(b.id as string);
    if (failed) return failed;
  }
  const enquiryIds = enquiries.data.map((e) => e.id as string);
  return run([
    () => db.from("quotations").delete().eq("lead_id", leadId),
    ...(enquiryIds.length ? [() => db.from("quotations").delete().in("enquiry_id", enquiryIds)] : []),
    // Follow-up tasks go with each enquiry.
    () => db.from("enquiries").delete().eq("lead_id", leadId),
    () => db.from("guest_leads").delete().eq("id", leadId),
  ], "Could not delete the customer. Try again.");
}

export type PurgedContent = { error: string | null; images: Set<string>; pages: number };

/**
 * A vehicle type with its photos, prices, number plates (ours and vendors'), website page and every booking on it
 * (as above). Quotations and enquiries that named it stay, without a vehicle type. Returns the images it showed.
 */
export async function purgeVehicleType(modelId: string): Promise<PurgedContent> {
  const db = serviceClient();
  const failure = (error: string): PurgedContent => ({ error, images: new Set(), pages: 0 });
  const [model, bookings, photos, vendorPhotos] = await Promise.all([
    db.from("vehicle_models").select("*").eq("id", modelId).maybeSingle(),
    db.from("bookings").select("id").eq("model_id", modelId),
    db.from("vehicle_images").select("url").eq("model_id", modelId),
    db.from("vendor_models").select("cover_url, photos").eq("model_id", modelId),
  ]);
  if (model.error || bookings.error || photos.error || vendorPhotos.error) return failure("Could not delete the vehicle. Try again.");
  for (const b of bookings.data) {
    const failed = await purgeBooking(b.id as string);
    if (failed) return failure(failed);
  }
  const page = await deleteAttachedPages("model_id", modelId);
  if (!page) return failure("Could not delete the vehicle's website page. Try again.");
  const failed = await run([
    () => db.from("vehicles").delete().eq("model_id", modelId),
    // Photos, prices and vendors' rates and photos for this type go with it.
    () => db.from("vehicle_models").delete().eq("id", modelId),
  ], "Could not delete the vehicle. Try again.");
  if (failed) return failure(failed);
  return { error: null, images: new Set([...imagesIn(model.data, photos.data, vendorPhotos.data), ...page.images]), pages: page.count };
}

/** A category with its website page and every vehicle type in it (as above). */
export async function purgeCategory(categoryId: string): Promise<PurgedContent> {
  const db = serviceClient();
  const { data: models, error } = await db.from("vehicle_models").select("id").eq("category_id", categoryId);
  if (error) return { error: "Could not delete the category. Try again.", images: new Set(), pages: 0 };
  const images = new Set<string>();
  let pages = 0;
  for (const m of models) {
    const r = await purgeVehicleType(m.id as string);
    r.images.forEach((i) => images.add(i));
    pages += r.pages;
    if (r.error) return { error: r.error, images, pages };
  }
  const page = await deleteAttachedPages("category_id", categoryId);
  if (!page) return { error: "Could not delete the category's website page. Try again.", images, pages };
  page.images.forEach((i) => images.add(i));
  const failed = await run([() => db.from("vehicle_categories").delete().eq("id", categoryId)], "Could not delete the category. Try again.");
  return { error: failed, images, pages: pages + page.count };
}

/**
 * A vendor with their payments, drivers (and what we paid those drivers), vehicles, prices and photos. Their trips
 * stay, without the vendor. Returns the photos they had.
 */
export async function purgeVendor(vendorId: string): Promise<PurgedContent> {
  const db = serviceClient();
  const [drivers, photos] = await Promise.all([
    db.from("drivers").select("id").eq("vendor_id", vendorId),
    db.from("vendor_models").select("cover_url, photos").eq("vendor_id", vendorId),
  ]);
  if (drivers.error || photos.error) return { error: "Could not delete the vendor. Try again.", images: new Set(), pages: 0 };
  const driverIds = drivers.data.map((d) => d.id as string);
  const failed = await run([
    () => db.from("vendor_payments").delete().eq("vendor_id", vendorId),
    ...(driverIds.length ? [() => db.from("driver_payments").delete().in("driver_id", driverIds)] : []),
    () => db.from("drivers").delete().eq("vendor_id", vendorId),
    () => db.from("vehicles").delete().eq("vendor_id", vendorId),
    // Prices and photo rows go with the vendor.
    () => db.from("vendors").delete().eq("id", vendorId),
  ], "Could not delete the vendor. Try again.");
  return { error: failed, images: failed ? new Set() : imagesIn(photos.data), pages: 0 };
}

/** A driver with what we paid them. Their trips stay and keep the driver's name written on them. */
export async function purgeDriver(driverId: string): Promise<string | null> {
  const db = serviceClient();
  return run([
    () => db.from("driver_payments").delete().eq("driver_id", driverId),
    () => db.from("drivers").delete().eq("id", driverId),
  ], "Could not delete the driver. Try again.");
}
