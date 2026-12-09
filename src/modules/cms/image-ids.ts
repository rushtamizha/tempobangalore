/** Our uploads sit in this Cloudinary folder (see modules/admin/cloudinary.ts). */
export const IMAGE_FOLDER = "ttbooking";

// A Cloudinary URL ends at whitespace, a quote, a bracket, a backslash (escaped JSON) or an HTML entity.
const URL_RE = /https:\/\/res\.cloudinary\.com\/[^\s"'<>()\\&]+/g;

/**
 * The public id of one of our own Cloudinary images, or null for any other URL. Transformations
 * (f_auto,q_auto, c_limit,w_800) and the version come before the folder, so the id starts at the folder.
 */
export function publicIdOf(url: string, cloud: string): string | null {
  const [, host, path] = /^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/([^?#]+)/.exec(url) ?? [];
  if (host !== cloud || !path) return null;
  let parts: string[];
  try { parts = decodeURIComponent(path).split("/"); } catch { return null; }
  const at = parts.indexOf(IMAGE_FOLDER);
  if (at < 0 || at >= parts.length - 1) return null;
  return parts.slice(at).join("/").replace(/\.[a-z0-9]+$/i, "");
}

/** Public ids of our images anywhere in some content: plain URLs, HTML, block JSON or whole database rows. */
export function imageIdsIn(content: unknown, cloud: string): Set<string> {
  const text = typeof content === "string" ? content : JSON.stringify(content ?? null);
  const ids = new Set<string>();
  for (const url of text.match(URL_RE) ?? []) {
    const id = publicIdOf(url, cloud);
    if (id) ids.add(id);
  }
  return ids;
}
