import "server-only";
import { createHmac, hkdfSync } from "node:crypto";

/**
 * The part of an IP address that stays the same for one visitor. An IPv4 address is used whole. A phone on IPv6 gets
 * a new address every day or so inside the same network, so only the network half (the first four groups) is used.
 */
export function ipKey(ip: string | null | undefined): string {
  const a = (ip ?? "").trim().toLowerCase();
  if (!a) return "unknown";
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (mapped) return mapped[1]!;
  if (!a.includes(":")) return a;
  const [head = "", tail] = a.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const groups = tail === undefined ? front : [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "") || "0").join(":")}::/64`;
}

/**
 * A stand-in for the visitor's IP address that can't be turned back into it: an HMAC with a key derived from the
 * server's service role key. The same address always gives the same value, so each visitor is counted once.
 */
export function visitorHash(ip: string | null | undefined, base = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "") {
  const key = Buffer.from(hkdfSync("sha256", base, "ttbooking-visitors", "v1", 32));
  return createHmac("sha256", key).update(ipKey(ip)).digest("base64url").slice(0, 32);
}
