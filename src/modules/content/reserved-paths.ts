/*
 * Addresses a blog post or an added company page can't take, because another part of the site answers there:
 * the routes in src/app, the company pages and policies that come with the site, and the addresses
 * next.config.ts sends on to one of them.
 */

const ROUTES = ["admin", "api", "blog", "book", "booking", "contact", "fleet", "services", "vehicles"];
const BUILT_IN = ["about", "pricing-policy", "cancellation-policy", "terms", "privacy-policy"];

/** Each address next.config.ts redirects, with the page it opens. */
const REDIRECTED: Record<string, string> = {
  "about-us": "About Us", "contact-us": "Contact Us", blogs: "Blogs", "terms-and-conditions": "Terms & Conditions",
  "terms-and-condition": "Terms & Conditions", privacy: "Privacy Policy", pricing: "Pricing Policy",
  cancellation: "Cancellation Policy", "refund-policy": "Cancellation Policy",
};

/** Why a top-level address can't be used, in words for the admin, or null when it is free of the site's own pages. */
export function reservedReason(slug: string): string | null {
  if (ROUTES.includes(slug) || BUILT_IN.includes(slug)) return "Another part of the website uses this address. Add a word or two.";
  const opens = REDIRECTED[slug];
  return opens ? `This address opens the ${opens} page. Use another address.` : null;
}
