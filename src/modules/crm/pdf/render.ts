import path from "node:path";
import { Font, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { DocumentPdf } from "./document-pdf";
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

/** Render any document (invoice, note, quotation, receipt, voucher) to an A4 PDF. */
export async function renderPdf(view: DocView): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(createElement(DocumentPdf, { view }) as unknown as ReactElement<DocumentProps>);
}
