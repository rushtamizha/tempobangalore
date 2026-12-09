import { describe, expect, it } from "vitest";
import { imageIdsIn, publicIdOf } from "@/modules/cms/image-ids";

const CLOUD = "demo-cloud";
const url = (path: string) => `https://res.cloudinary.com/${CLOUD}/image/upload/${path}`;

describe("publicIdOf", () => {
  it("reads the id from a stored URL, with or without transformations and version", () => {
    expect(publicIdOf(url("f_auto,q_auto/v1733312345/ttbooking/blog/abc123.jpg"), CLOUD)).toBe("ttbooking/blog/abc123");
    expect(publicIdOf(url("c_limit,w_828/f_auto,q_auto/v17/ttbooking/fleet/x9.webp"), CLOUD)).toBe("ttbooking/fleet/x9");
    expect(publicIdOf(url("v17/ttbooking/general/plain"), CLOUD)).toBe("ttbooking/general/plain");
  });

  it("ignores other clouds, other folders and other hosts", () => {
    expect(publicIdOf(`https://res.cloudinary.com/someone-else/image/upload/v1/ttbooking/blog/a.jpg`, CLOUD)).toBeNull();
    expect(publicIdOf(url("v1/other-folder/a.jpg"), CLOUD)).toBeNull();
    expect(publicIdOf(url("v1/ttbooking"), CLOUD)).toBeNull();
    expect(publicIdOf("https://example.com/ttbooking/blog/a.jpg", CLOUD)).toBeNull();
    expect(publicIdOf("/images/hero/bus.jpg", CLOUD)).toBeNull();
  });
});

describe("imageIdsIn", () => {
  it("finds images in rows, block JSON, HTML and srcset lists", () => {
    const row = {
      hero_image_url: url("f_auto,q_auto/v1/ttbooking/blog/hero.jpg"),
      blocks: [{ type: "image", url: url("f_auto,q_auto/v2/ttbooking/blog/one.png") }, { type: "text", text: `[see](${url("v3/ttbooking/blog/linked.jpg")})` }],
      body: `<p><img src="${url("v4/ttbooking/blog/inline.jpg")}" srcset="${url("c_limit,w_640/v4/ttbooking/blog/inline.jpg")} 640w, ${url("c_limit,w_828/v4/ttbooking/blog/inline.jpg")} 828w"></p>`,
      og_image_url: "/images/hero/bus.jpg",
    };
    expect([...imageIdsIn(row, CLOUD)].sort()).toEqual(["ttbooking/blog/hero", "ttbooking/blog/inline", "ttbooking/blog/linked", "ttbooking/blog/one"]);
  });

  it("stops a URL at an HTML entity so the id still matches", () => {
    expect([...imageIdsIn(`<img src=&quot;${url("v1/ttbooking/blog/a.jpg")}&quot;>`, CLOUD)]).toEqual(["ttbooking/blog/a"]);
  });

  it("returns nothing for empty content", () => {
    expect(imageIdsIn(null, CLOUD).size).toBe(0);
    expect(imageIdsIn("", CLOUD).size).toBe(0);
  });
});
