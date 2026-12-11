import path from "node:path";
import { Font, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { DocumentPdf } from "./document-pdf";
import { pageCount } from "./page-count";
import type { DocView } from "./types";

// The website's fonts: Space Grotesk for text, Bricolage Grotesque for titles and amounts. Fonts and the logo are
// read from disk; next.config.ts includes these files in the server build (outputFileTracingIncludes) because
// Vercel functions can't see node_modules or public/ otherwise.
const FONT_DIR = path.join(process.cwd(), "node_modules/@expo-google-fonts");
export const PDF_LOGO_PATH = path.join(process.cwd(), "public/images/logo.png");

const font = (pkg: string, file: string, weight: string, fontWeight: number) =>
  ({ src: path.join(FONT_DIR, pkg, weight, `${file}_${weight}.ttf`), fontWeight });

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Space Grotesk",
    fonts: [
      font("space-grotesk", "SpaceGrotesk", "400Regular", 400),
      font("space-grotesk", "SpaceGrotesk", "500Medium", 500),
      font("space-grotesk", "SpaceGrotesk", "600SemiBold", 600),
      font("space-grotesk", "SpaceGrotesk", "700Bold", 700),
    ],
  });
  Font.register({
    family: "Bricolage Grotesque",
    fonts: [
      font("bricolage-grotesque", "BricolageGrotesque", "600SemiBold", 600),
      font("bricolage-grotesque", "BricolageGrotesque", "700Bold", 700),
      font("bricolage-grotesque", "BricolageGrotesque", "800ExtraBold", 800),
    ],
  });
  // Keep words whole: no automatic hyphenation in names, places or amounts.
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

/**
 * Render any document (invoice, note, quotation, receipt, voucher, statement) to an A4 PDF. A document that fits on
 * one page has its terms and signature at the foot of the page. A longer one is rendered a second time with them
 * straight after the content, so its last page has no gap in the middle.
 */
export async function renderPdf(view: DocView): Promise<Buffer> {
  registerFonts();
  const render = (anchorSignOff: boolean) =>
    renderToBuffer(createElement(DocumentPdf, { view, anchorSignOff }) as unknown as ReactElement<DocumentProps>);
  const pdf = await render(true);
  return pageCount(pdf) > 1 ? render(false) : pdf;
}
