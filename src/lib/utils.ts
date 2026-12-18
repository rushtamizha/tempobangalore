import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatINR = (n: number) => inr.format(n);

export const IST = "Asia/Kolkata";

export function formatDateTime(iso: string | Date) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: IST }).format(new Date(iso));
}

export function formatDate(iso: string | Date) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: IST }).format(new Date(iso));
}

/** Convert an <input type="datetime-local"> value (always interpreted as IST) to an ISO string. */
export function istLocalToISO(local: string) {
  return new Date(`${local.length === 16 ? `${local}:00` : local}+05:30`).toISOString();
}

/** ISO → "YYYY-MM-DDTHH:mm" in IST, for datetime-local inputs. */
export function isoToISTLocal(iso: string) {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  return d.toISOString().slice(0, 16);
}

/** Calendar date (YYYY-MM-DD) in IST. */
export function istDate(iso: string | Date) {
  return new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
}

export function absoluteUrl(path = "/") {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ttbooking.in";
  return new URL(path, base).toString();
}

/** "Kerala", "Kerala and Goa", "Goa, Kerala and Tamil Nadu". */
export const andList = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
