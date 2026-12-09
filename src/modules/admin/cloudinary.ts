import "server-only";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import { env } from "@/lib/env";
import { IMAGE_FOLDER } from "@/modules/cms/image-ids";

export const UPLOAD_LIMITS = { maxBytes: 8 * 1024 * 1024, formats: ["jpg", "jpeg", "png", "webp", "avif"] };
const FOLDER = IMAGE_FOLDER;

function configured() {
  if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET || !env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME) return false;
  cloudinary.config({ cloud_name: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
  return true;
}

/** Short-lived signature for a direct browser → Cloudinary upload restricted to image formats in our folder. */
export function signUpload(subfolder: string) {
  if (!configured()) return null;
  const folder = `${FOLDER}/${subfolder.replace(/[^a-z0-9-]/g, "").slice(0, 30) || "general"}`;
  const timestamp = Math.round(Date.now() / 1000);
  // Cloudinary stores at most 2400 px on the long side: phone photos arrive smaller, and storage lasts longer. Every
  // copy the site shows is made from this one (src/lib/image-loader.ts).
  const params = { timestamp, folder, allowed_formats: UPLOAD_LIMITS.formats.join(","), overwrite: false, unique_filename: true, transformation: "c_limit,w_2400,h_2400" };
  const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET!);
  return { ...params, signature, apiKey: env.CLOUDINARY_API_KEY!, cloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME!, maxBytes: UPLOAD_LIMITS.maxBytes };
}

const resultSchema = z.object({
  public_id: z.string().max(300).startsWith(`${FOLDER}/`),
  version: z.coerce.number(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  secure_url: z.string().url().startsWith("https://res.cloudinary.com/"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  format: z.string(),
  resource_type: z.literal("image"),
}).passthrough();

/** Verify Cloudinary's response signature so clients can't register arbitrary URLs as media. */
export function verifyUploadResult(raw: unknown) {
  if (!configured()) return null;
  const r = resultSchema.safeParse(raw);
  if (!r.success) return null;
  const expected = cloudinary.utils.api_sign_request({ public_id: r.data.public_id, version: r.data.version }, env.CLOUDINARY_API_SECRET!);
  if (expected !== r.data.signature) return null;
  if (r.data.bytes > UPLOAD_LIMITS.maxBytes || !UPLOAD_LIMITS.formats.includes(r.data.format)) {
    void cloudinary.uploader.destroy(r.data.public_id).catch(() => {});
    return null;
  }
  // Store an auto-format/quality delivery URL; the image loader (src/lib/image-loader.ts) adds the width.
  const url = r.data.secure_url.replace("/upload/", "/upload/f_auto,q_auto/");
  return { public_id: r.data.public_id, url, width: r.data.width, height: r.data.height, bytes: r.data.bytes, format: r.data.format, folder: r.data.public_id.split("/").slice(0, -1).join("/") };
}

/** Delete one of our images from Cloudinary and the CDN cache. True once it's gone, or if it was already gone. */
export async function destroyImage(publicId: string) {
  if (!configured() || !publicId.startsWith(`${FOLDER}/`)) return false;
  const r = await cloudinary.uploader.destroy(publicId, { invalidate: true, resource_type: "image" });
  return r.result === "ok" || r.result === "not found";
}
