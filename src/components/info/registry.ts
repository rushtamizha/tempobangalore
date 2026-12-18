import type { ReactNode } from "react";
import type { SitePageSlug } from "@/modules/content/site-pages";
import { About } from "./about";
import { CancellationPolicy } from "./cancellation-policy";
import { PricingPolicy } from "./pricing-policy";
import { PrivacyPolicy } from "./privacy-policy";
import { Terms } from "./terms";

export interface SitePage { Page: () => Promise<ReactNode> }

/**
 * Pages that come with the site, by their address. Their facts come from Admin → Settings, the fleet and the tariff;
 * their name, heading, summary and Google text from Admin → Content → Company & policy pages
 * (src/modules/content/site-pages.ts). A page published in the admin with the same address takes the place of the one here.
 */
export const SITE_PAGES: Record<SitePageSlug, SitePage> & Record<string, SitePage | undefined> = {
  about: { Page: About },
  "pricing-policy": { Page: PricingPolicy },
  "cancellation-policy": { Page: CancellationPolicy },
  terms: { Page: Terms },
  "privacy-policy": { Page: PrivacyPolicy },
};
