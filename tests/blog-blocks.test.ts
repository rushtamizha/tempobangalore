import { describe, expect, it } from "vitest";
import {
  blocksSchema, blocksToHtml, bookingHref, bookingTitle, cleanBlocks, inlineHtml, linkTarget, NEW_BLOCK, normalizeHref, plainText,
  postHeadings, readBlocks, wordCount, type Block,
} from "@/modules/cms/blog-blocks";
import { htmlToBlocks } from "@/modules/cms/blog-html";

describe("inline markup", () => {
  it("turns links, bold and italic into plain text", () => {
    expect(plainText("See [the fleet](/fleet), **12 seats** and *AC*.")).toBe("See the fleet, 12 seats and AC.");
  });

  it("leaves stray asterisks alone", () => {
    expect(plainText("2 * 3 * 4")).toBe("2 * 3 * 4");
    expect(inlineHtml("2 * 3 * 4")).toBe("2 * 3 * 4");
  });

  it("escapes text and only links safe addresses", () => {
    expect(inlineHtml("<b>x</b> [a](/book) [b](javascript:void) [c](http://x.com)"))
      .toBe('&lt;b&gt;x&lt;/b&gt; <a href="/book">a</a> b c');
    expect(inlineHtml("line one\nline **two**")).toBe("line one<br>line <strong>two</strong>");
  });

  it("knows which links stay on the site", () => {
    expect(linkTarget("/vehicles/urbania-13-seater")).toEqual({ href: "/vehicles/urbania-13-seater", internal: true });
    expect(linkTarget("#getting-there")?.internal).toBe(true);
    expect(linkTarget("https://maps.google.com")?.internal).toBe(false);
    expect(linkTarget("tel:+919999999999")?.internal).toBe(false);
    expect(linkTarget("//evil.com")).toBeNull();
    expect(linkTarget("javascript:alert(1)")).toBeNull();
  });

  it("tidies typed link addresses", () => {
    expect(normalizeHref(" book ")).toBe("/book");
    expect(normalizeHref("example.com/a")).toBe("https://example.com/a");
    expect(normalizeHref("http://example.com")).toBe("https://example.com");
    expect(normalizeHref("/fleet")).toBe("/fleet");
    expect(normalizeHref("")).toBe("");
  });
});

describe("booking links", () => {
  it("fills in the place and trip type", () => {
    expect(bookingHref("Nandi Hills")).toBe("/book?trip=round_trip&to=Nandi+Hills");
    expect(bookingHref("", "local")).toBe("/book?trip=local");
  });

  it("titles the booking box from its place and trip", () => {
    const b = NEW_BLOCK.booking();
    expect(bookingTitle({ ...b, to: "Coorg" })).toBe("Book a trip to Coorg");
    expect(bookingTitle({ ...b, trip: "airport" })).toBe("Book an airport transfer");
    expect(bookingTitle({ ...b, title: "Weekend in Coorg" })).toBe("Weekend in Coorg");
  });
});

describe("saving blocks", () => {
  it("accepts every new block", () => {
    const all = Object.values(NEW_BLOCK).map((make) => make());
    expect(blocksSchema.safeParse(all).success).toBe(true);
  });

  it("rejects unsafe photo and button links", () => {
    expect(blocksSchema.safeParse([{ ...NEW_BLOCK.image(), src: "http://x.com/a.jpg" }]).success).toBe(false);
    expect(blocksSchema.safeParse([{ ...NEW_BLOCK.button(), href: "javascript:alert(1)" }]).success).toBe(false);
    expect(blocksSchema.safeParse([{ ...NEW_BLOCK.vehicles(), models: ["Bad Slug"] }]).success).toBe(false);
  });

  it("drops empty blocks, empty points and empty rows", () => {
    const blocks: Block[] = [
      NEW_BLOCK.paragraph(),
      { type: "list", ordered: false, items: ["One", "", "Two"] },
      { type: "table", caption: "", columns: ["A", "B"], rows: [["1", "2"], ["", ""]] },
      NEW_BLOCK.place(),
      NEW_BLOCK.vehicles(),
    ];
    expect(cleanBlocks(blocks)).toEqual([
      { type: "list", ordered: false, items: ["One", "Two"] },
      { type: "table", caption: "", columns: ["A", "B"], rows: [["1", "2"]] },
      NEW_BLOCK.vehicles(),
    ]);
  });

  it("skips saved blocks that no longer fit", () => {
    expect(readBlocks([{ type: "paragraph", text: "Hi" }, { type: "video", src: "x" }, null])).toEqual([{ type: "paragraph", text: "Hi" }]);
    expect(readBlocks(undefined)).toEqual([]);
  });
});

describe("reading a post", () => {
  const post: Block[] = [
    { type: "paragraph", text: "Nandi Hills is a short drive from [Bangalore](/blog)." },
    { type: "heading", level: 2, text: "Places to see" },
    { ...NEW_BLOCK.place(), name: "Tipu's Drop", distance: "61 km", book: true },
    { type: "heading", level: 2, text: "Places to see" },
    { ...NEW_BLOCK.vehicles(), show: "models", models: ["urbania-13-seater"] },
    { ...NEW_BLOCK.booking(), to: "Nandi Hills" },
  ];

  it("gives headings and places unique ids for the contents list", () => {
    expect(postHeadings(post)).toEqual([
      { index: 1, id: "places-to-see", text: "Places to see", level: 2 },
      { index: 2, id: "tipus-drop", text: "Tipu's Drop", level: 3 },
      { index: 3, id: "places-to-see-2", text: "Places to see", level: 2 },
    ]);
  });

  it("writes an HTML copy with real links for the SEO score", () => {
    const html = blocksToHtml(post, { categories: {}, models: { "urbania-13-seater": "Urbania 13 Seater" } });
    expect(html).toContain('<p>Nandi Hills is a short drive from <a href="/blog">Bangalore</a>.</p>');
    expect(html).toContain("<h3>Tipu&#39;s Drop</h3>");
    expect(html).toContain("<li>From Bangalore: 61 km</li>");
    expect(html).toContain('<a class="cta-button" href="/book?trip=round_trip&amp;to=Tipu%27s+Drop">');
    expect(html).toContain('<a href="/vehicles/urbania-13-seater">Urbania 13 Seater</a>');
    expect(html).toContain("Book a trip to Nandi Hills");
  });

  it("counts the words the writer wrote", () => {
    expect(wordCount([{ type: "paragraph", text: "One **two** [three](/x)" }, { type: "list", ordered: true, items: ["four five"] }])).toBe(5);
    expect(wordCount([NEW_BLOCK.booking(), NEW_BLOCK.vehicles()])).toBe(0);
  });
});

describe("older HTML posts", () => {
  it("turn into blocks", () => {
    const blocks = htmlToBlocks([
      "<h2>Getting there</h2>",
      '<p>Take the <strong>airport road</strong> and read <a href="/fleet">our fleet</a>.<br>Leave early.</p>',
      "<ul><li><p>Water</p></li><li>Jacket</li></ul>",
      '<p><img src="https://res.cloudinary.com/x/a.jpg" alt="Hills"></p>',
      "<table><tbody><tr><th>Vehicle</th><th>Seats</th></tr><tr><td>Urbania</td><td>13</td></tr></tbody></table>",
      "<blockquote><p>Great trip</p></blockquote>",
      '<p><a class="cta-button" href="/book">Check fares</a></p>',
      "<h4>Small</h4>",
    ].join(""));
    expect(blocks).toEqual([
      { type: "heading", level: 2, text: "Getting there" },
      { type: "paragraph", text: "Take the **airport road** and read [our fleet](/fleet).\nLeave early." },
      { type: "list", ordered: false, items: ["Water", "Jacket"] },
      { type: "image", src: "https://res.cloudinary.com/x/a.jpg", alt: "Hills", caption: "" },
      { type: "table", caption: "", columns: ["Vehicle", "Seats"], rows: [["Urbania", "13"]] },
      { type: "quote", text: "Great trip", cite: "" },
      { type: "button", label: "Check fares", href: "/book" },
      { type: "heading", level: 3, text: "Small" },
    ]);
    expect(blocksSchema.safeParse(blocks).success).toBe(true);
  });
});
