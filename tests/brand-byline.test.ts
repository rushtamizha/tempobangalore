import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminBrand } from "@/components/admin/brand";
import { Logo } from "@/components/site/logo";
import { BRAND_BYLINE } from "@/lib/brand";
import type { SiteSettings } from "@/modules/content/types";
import { bookingStatusEmail, documentEmail } from "@/modules/email/templates";

// "by Olyezy" goes under the TTBooking.in name everywhere the name is drawn. PDFs share one letterhead
// (document-pdf.tsx), checked by eye in docs/samples, since react-pdf compresses its text.
const site = { name: "TTBooking.in", logoUrl: "" } as SiteSettings;

describe("by Olyezy under the TTBooking.in name", () => {
  it("reads by Olyezy", () => {
    expect(BRAND_BYLINE).toBe("by Olyezy");
  });

  it("shows in the site logo in the header and the dark footer", () => {
    for (const light of [false, true]) {
      expect(renderToStaticMarkup(h(Logo, { site, light }))).toContain(">by Olyezy</span>");
    }
  });

  it("shows in the admin logo on the sidebar and the sign-in page", () => {
    expect(renderToStaticMarkup(h(AdminBrand, {}))).toContain(">by Olyezy · Admin console</span>");
    expect(renderToStaticMarkup(h(AdminBrand, { onLight: true }))).toContain(">by Olyezy · Admin console</span>");
  });

  it("shows in the email header under the site name", () => {
    const doc = documentEmail({ siteName: "TTBooking.in", title: "Quotation QT/26-27/0007", name: "Priya", intro: "Your quotation.", rows: [], linkLabel: "Open quotation", url: "https://www.ttbooking.in/", supportPhone: "+91 99006 10570" });
    const status = bookingStatusEmail({ siteName: "TTBooking.in", reference: "TIB1", guestName: "Priya", status: "confirmed", when: "10 Dec 2026", vehicleName: "Tempo Traveller", viewUrl: "https://www.ttbooking.in/", supportPhone: "+91 99006 10570" });
    for (const { html } of [doc, status]) expect(html).toMatch(/TTBooking\.in<\/div><div[^>]*>by Olyezy<\/div>/);
  });
});
