/** The website's two contact buttons, as counted in Admin → Call & WhatsApp clicks. */
export type ContactKind = "call" | "whatsapp";

export const CONTACT_KIND_LABEL: Record<ContactKind, string> = { call: "Call", whatsapp: "WhatsApp" };

/**
 * Which contact button a link is. Every `tel:` link on the site is the business's phone. A WhatsApp link counts only
 * when it opens a chat with a number (wa.me/919876543210, api.whatsapp.com/send?phone=…); "Share on WhatsApp" on a
 * blog post has no number and isn't a way to reach us.
 */
export function contactKind(href: string): ContactKind | null {
  if (/^\s*tel:/i.test(href)) return "call";
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "wa.me") return /^\/\d{6,15}\/?$/.test(u.pathname) ? "whatsapp" : null;
  if (host === "api.whatsapp.com" || host === "web.whatsapp.com" || u.protocol === "whatsapp:") {
    return /^\+?\d{6,15}$/.test(u.searchParams.get("phone") ?? "") ? "whatsapp" : null;
  }
  return null;
}
