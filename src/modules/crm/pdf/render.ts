import path from "node:path";
import { Font, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { DocumentPdf } from "./document-pdf";
import type { DocView } from "./types";

// Fonts and the logo are read from disk; next.config.ts includes these files in the server build
// (outputFileTracingIncludes) because Vercel functions can't see node_modules or public/ otherwise.
const FONT_DIR = path.join(process.cwd(), "node_modules/@expo-google-fonts/inter");
export const PDF_LOGO_PATH = path.join(process.cwd(), "public/images/logo.png");

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(FONT_DIR, "400Regular/Inter_400Regular.ttf"), fontWeight: 400 },
      { src: path.join(FONT_DIR, "600SemiBold/Inter_600SemiBold.ttf"), fontWeight: 600 },
      { src: path.join(FONT_DIR, "700Bold/Inter_700Bold.ttf"), fontWeight: 700 },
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
