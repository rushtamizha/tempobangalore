import { Document, Page, Text, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { createElement as h, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { pageCount } from "@/modules/crm/pdf/page-count";

const pdf = (body: string) => Buffer.from(`%PDF-1.3\n${body}\n%%EOF`, "latin1");

describe("pageCount", () => {
  it("reads the page tree's count, whatever order its keys are in", () => {
    expect(pageCount(pdf("1 0 obj\n<<\n/Type /Catalog\n/Pages 2 0 R\n>>\nendobj\n2 0 obj\n<<\n/Type /Pages\n/Count 1\n/Kids [3 0 R]\n>>\nendobj"))).toBe(1);
    expect(pageCount(pdf("2 0 obj\n<<\n/Count 3\n/Type /Pages\n/Kids [3 0 R 4 0 R 5 0 R]\n>>\nendobj"))).toBe(3);
  });

  it("ignores other dictionaries with a count, and returns 0 without a page tree", () => {
    expect(pageCount(pdf("4 0 obj\n<<\n/Type /Outlines\n/Count 7\n>>\nendobj\n2 0 obj\n<<\n/Type /Pages\n/Count 2\n/Kids [3 0 R 5 0 R]\n>>\nendobj"))).toBe(2);
    expect(pageCount(pdf("3 0 obj\n<<\n/Type /Page\n/Parent 2 0 R\n>>\nendobj"))).toBe(0);
  });

  it("counts the pages of a file react-pdf wrote", async () => {
    const doc = h(Document, null, h(Page, { size: "A4" }, h(Text, null, "One")), h(Page, { size: "A4" }, h(Text, null, "Two")));
    expect(pageCount(await renderToBuffer(doc as unknown as ReactElement<DocumentProps>))).toBe(2);
  });
});
