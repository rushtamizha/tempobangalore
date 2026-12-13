export interface SiteLink { href: string; label: string; /** One short line about the page, shown under its name in menus and on cards. */ hint: string }

/**
 * The company pages and policies, as the menu, the footer, the sitemap and the cards at the end of each policy list
 * them. The text of each page is in src/components/info, except Contact and Blogs, which have routes of their own.
 */
export const COMPANY_LINKS: SiteLink[] = [
  { href: "/about", label: "About Us", hint: "What we rent and where we are" },
  { href: "/contact", label: "Contact Us", hint: "Call, WhatsApp, email or visit" },
  { href: "/blog", label: "Blogs", hint: "Routes, fares and trip planning" },
];

export const POLICY_LINKS: SiteLink[] = [
  { href: "/pricing-policy", label: "Pricing Policy", hint: "How your fare is worked out" },
  { href: "/cancellation-policy", label: "Cancellation Policy", hint: "What it costs to cancel" },
  { href: "/terms", label: "Terms & Conditions", hint: "What applies when you book" },
  { href: "/privacy-policy", label: "Privacy Policy", hint: "What we do with your details" },
];
