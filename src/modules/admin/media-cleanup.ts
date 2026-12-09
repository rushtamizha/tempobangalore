import "server-only";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { imageIdsIn } from "@/modules/cms/image-ids";
import { destroyImage } from "./cloudinary";

/**
 * Every table whose rows can show an uploaded image, in any column. Bookings, documents, emails and logs never
 * hold website images, so they aren't read.
 */
const SOURCES = [
  "pages", "page_sections", "faqs", "vehicle_categories", "vehicle_models", "vehicle_images", "services", "partners",
  "homepage_sections", "settings", "testimonials", "vendor_models",
];
/** An upload has this long to be saved into a page before the daily sweep treats it as left over. */
const GRACE_MS = 2 * 86_400_000;

/** Our Cloudinary images anywhere in some content (rows, HTML, block JSON). */
export function imagesIn(...content: unknown[]): Set<string> {
  const cloud = env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  return cloud ? imageIdsIn(content, cloud) : new Set();
}

/** Images the old version of something showed and the new one doesn't: removed, or replaced by another upload. */
export function droppedImages(before: unknown, after: unknown): string[] {
  const kept = imagesIn(after);
  return [...imagesIn(before)].filter((id) => !kept.has(id));
}

/** Every image the site still shows, or null when a table couldn't be read (then nothing may be deleted). */
async function imagesInUse(): Promise<Set<string> | null> {
  const db = serviceClient();
  const used = new Set<string>();
  for (const table of SOURCES) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(table).select("*").range(from, from + 999);
      if (error) {
        console.error(`Image cleanup stopped: couldn't read ${table}`, error.message);
        return null;
      }
      for (const id of imagesIn(data)) used.add(id);
      if (data.length < 1000) break;
    }
  }
  return used;
}

/**
 * Delete the given images from Cloudinary, and their media rows, unless a page, vehicle, setting or any other
 * content still shows them. Returns how many went. Runs after the response (after()), so errors only get logged.
 */
export async function deleteUnusedImages(candidates: Iterable<string>): Promise<number> {
  const ids = [...new Set(candidates)];
  if (!ids.length) return 0;
  const used = await imagesInUse();
  if (!used) return 0;
  const db = serviceClient();
  let deleted = 0;
  for (const id of ids) {
    if (used.has(id)) continue;
    try {
      if (!(await destroyImage(id))) continue;
      await db.from("media_assets").delete().eq("public_id", id);
      deleted++;
    } catch (e) {
      console.error("Image cleanup failed for", id, e instanceof Error ? e.message : e);
    }
  }
  return deleted;
}

/** Daily: uploads that never made it into a page, or that a page dropped without a cleanup, older than two days. */
export async function sweepUnusedUploads(limit = 200): Promise<number> {
  const { data, error } = await serviceClient().from("media_assets").select("public_id")
    .lt("created_at", new Date(Date.now() - GRACE_MS).toISOString()).order("created_at").limit(limit);
  if (error) {
    console.error("Image sweep couldn't read media_assets", error.message);
    return 0;
  }
  return deleteUnusedImages(data.map((r) => r.public_id as string));
}
