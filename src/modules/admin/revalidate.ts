import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

/** Invalidate cached public content after an admin change. Future searches/tariffs update immediately. */
export function revalidateContent(tags: string[], paths: string[] = []) {
  for (const t of new Set(tags)) revalidateTag(t);
  for (const p of paths) revalidatePath(p);
}
