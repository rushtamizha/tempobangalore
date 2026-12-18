import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/*
 * Keys for outside services that the owner types into the admin (the Telegram bot token) are stored encrypted, so a
 * database export or backup alone doesn't reveal them. AES-256-GCM with a key derived from the server's Supabase
 * service role key, which never leaves the server. If that key is ever changed, saved values can't be read any more
 * and the admin asks for them again.
 */

function keyFrom(base: string | undefined) {
  if (!base) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return Buffer.from(hkdfSync("sha256", base, "ttbooking-app-secrets", "v1", 32));
}

/** "v1.<iv>.<ciphertext>.<tag>", all base64url. */
export function sealSecret(plain: string, base = process.env.SUPABASE_SERVICE_ROLE_KEY) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(base), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), data.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

/** The plain value, or null when it was changed, sealed with another key or isn't a sealed value at all. */
export function openSecret(sealed: string, base = process.env.SUPABASE_SERVICE_ROLE_KEY): string | null {
  try {
    const [version, iv, data, tag] = sealed.split(".");
    if (version !== "v1" || !iv || !data || !tag) return null;
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(base), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
