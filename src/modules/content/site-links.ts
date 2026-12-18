import { NO_SITE_PAGES, siteLinks } from "./site-pages";

export interface SiteLink { href: string; label: string; /** One short line about the page, shown under its name in menus and on cards. */ hint: string }

/**
 * The Company and Policies menus as the site comes, before anything is saved in Admin → Content → Company & policy
 * pages: About Us, Contact and Blogs, and the four policies. The site shows the saved ones (getSiteLinks), which can
 * have other names, added pages and fewer pages.
 */
const DEFAULT_LINKS = siteLinks(NO_SITE_PAGES);
export const COMPANY_LINKS: SiteLink[] = DEFAULT_LINKS.company;
export const POLICY_LINKS: SiteLink[] = DEFAULT_LINKS.policies;
