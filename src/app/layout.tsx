import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Space_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { MotionProvider } from "@/components/site/motion-provider";
import { NavigationProgress } from "@/components/site/navigation-progress";
import { DEFAULT_OG_IMAGE } from "@/modules/cms/seo";
import "./globals.css";

const space = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap", weight: ["600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://ttbooking.in"),
  title: { default: "Tempo Traveller & Urbania Rental in Bangalore | TTBooking.in", template: "%s | TTBooking.in" },
  description: "Book Tempo Traveller and Force Urbania rentals in Bangalore for outstation trips, weddings, airport transfers and local sightseeing. Transparent tariff.",
  applicationName: "TTBooking.in",
  formatDetection: { telephone: false },
  openGraph: { type: "website", siteName: "TTBooking.in", locale: "en_IN", images: [DEFAULT_OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE.url] },
};

export const viewport: Viewport = { themeColor: "#3B82F6", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${space.variable} ${bricolage.variable}`}>
      <body>
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
