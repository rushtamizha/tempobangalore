import type { ReactNode } from "react";
import { About } from "./about";
import { CancellationPolicy } from "./cancellation-policy";
import { PricingPolicy } from "./pricing-policy";
import { PrivacyPolicy } from "./privacy-policy";
import { Terms } from "./terms";

export interface SitePage { title: string; description: string; Page: () => Promise<ReactNode> }

/**
 * Pages that come with the site, by their address. Their facts come from Admin → Settings, the fleet and the tariff.
 * A page published in the admin with the same address takes the place of the one here.
 */
export const SITE_PAGES: Record<string, SitePage> = {
  about: {
    title: "About Us: Group Vehicle Rental in Bangalore",
    description: "TTBooking.in by Olyezy rents Tempo Travellers, Force Urbanias, mini buses and buses with a driver from Bangalore. See what we rent and where to find us.",
    Page: About,
  },
  "pricing-policy": {
    title: "Pricing Policy",
    description: "How TTBooking.in works out the fare for outstation trips, local hire and airport transfers in Bangalore, what it covers and what you pay on top.",
    Page: PricingPolicy,
  },
  "cancellation-policy": {
    title: "Cancellation Policy",
    description: "What it costs to cancel a Tempo Traveller, Urbania or bus booking with TTBooking.in, how to cancel, and how to change your trip instead.",
    Page: CancellationPolicy,
  },
  terms: {
    title: "Terms & Conditions",
    description: "Booking, fare, payment and cancellation terms for Tempo Traveller, Force Urbania and bus rentals with a driver from TTBooking.in in Bangalore.",
    Page: Terms,
  },
  "privacy-policy": {
    title: "Privacy Policy",
    description: "What TTBooking.in collects when you enquire or book, why we need it, who sees it, and how to have your details corrected or deleted.",
    Page: PrivacyPolicy,
  },
};
