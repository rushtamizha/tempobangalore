import "server-only";

/**
 * Photos dropped into public/images/hero/ (sorted by file name). The list is built once at build time in
 * next.config.ts (HERO_IMAGES), so this works on hosts without a runtime filesystem. Add or remove photos, then redeploy.
 */
export function heroFolderImages(): string[] {
  try {
    const list: unknown = JSON.parse(process.env.HERO_IMAGES ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
