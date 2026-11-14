import "server-only";
import { cookies, draftMode } from "next/headers";

export const PREVIEW_COOKIE = "tib_preview";

/**
 * Preview token for draft pages. Kept in an HttpOnly cookie (not the URL) so published pages never read
 * searchParams and stay statically cached; cookies are only touched when draft mode is on.
 */
export async function previewToken(): Promise<string | undefined> {
  if (!(await draftMode()).isEnabled) return undefined;
  return (await cookies()).get(PREVIEW_COOKIE)?.value;
}
