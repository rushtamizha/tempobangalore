/**
 * The number of pages in a PDF written by react-pdf (PDFKit): the /Count of the page tree, the dictionary marked
 * /Type /Pages. Returns 0 when there is no page tree, so a caller can treat the file as "unknown".
 */
export function pageCount(pdf: Uint8Array): number {
  const text = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength).toString("latin1");
  const tree = /<<[^>]*\/Type\s*\/Pages\b[^>]*>>/.exec(text)?.[0];
  const count = tree ? /\/Count\s+(\d+)/.exec(tree)?.[1] : undefined;
  return count ? Number(count) : 0;
}
