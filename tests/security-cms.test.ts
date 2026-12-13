import { describe, expect, it } from "vitest";
import { adminNav } from "@/components/admin/nav";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { escapeSearch, toCsv } from "@/modules/admin/data";
import { parseJsonLd } from "@/modules/admin/json-ld";
import { getResource, resourceSchema, RESOURCES } from "@/modules/admin/resources";
import { pageMetadata } from "@/modules/cms/seo";
import type { CmsPage } from "@/modules/content/types";

describe("rich text sanitisation", () => {
  it("strips scripts, handlers and javascript: URLs", () => {
    const out = sanitizeRichText('<h2 onclick="x()">Hi</h2><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="https://a/b.jpg" onerror="x">');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/);
    expect(out).toContain('<h2>Hi</h2>');
    expect(out).toContain('<img src="https://a/b.jpg" loading="lazy" />');
  });
  it("marks external links nofollow", () => {
    expect(sanitizeRichText('<a href="https://evil.example">x</a>')).toContain('rel="noopener noreferrer nofollow"');
    expect(sanitizeRichText('<a href="/fleet">x</a>')).toBe('<a href="/fleet">x</a>');
  });
});

describe("admin resource schemas", () => {
  const services = resourceSchema(getResource("services")!);
  const valid = { title: "Outstation trips", slug: "outstation-trips", description: "Trips from Bangalore.", is_published: true, sort_order: 1 };

  it("accepts a valid record and rejects unknown fields (mass assignment)", () => {
    expect(services.safeParse(valid).success).toBe(true);
    expect(services.safeParse({ ...valid, created_at: "2026-01-01" }).success).toBe(false);
    expect(services.safeParse({ ...valid, id: "x" }).success).toBe(false);
  });

  it("validates slugs, links and post schema JSON", () => {
    for (const slug of ["Bad Slug", "a--b", "-x", "x/", "../etc"]) expect(services.safeParse({ ...valid, slug }).success).toBe(false);
    expect(services.safeParse({ ...valid, slug: "locations/whitefield" }).success).toBe(true);
    for (const link of ["javascript:alert(1)", "//evil.com"]) {
      expect(services.safeParse({ ...valid, link_href: link }).success).toBe(false);
      expect(services.safeParse({ ...valid, image_url: link }).success).toBe(false);
    }
    expect(services.safeParse({ ...valid, link_href: "/book?trip=round_trip" }).success).toBe(true);
    expect(parseJsonLd("{bad").ok).toBe(false);
    expect(parseJsonLd('{"name":"no type"}').ok).toBe(false);
    expect(parseJsonLd('<script type="application/ld+json">{"@type":"Service"}</script>').ok).toBe(true);
  });

  it("never lets read-only fields be written", () => {
    const disc = resourceSchema(getResource("discounts")!);
    expect(disc.safeParse({ name: "X", kind: "flat", value: 100, is_active: true, auto_apply: false, used_count: 0 }).success).toBe(false);
    for (const r of RESOURCES) for (const f of r.fields.filter((x) => x.readOnly)) expect(Object.keys(resourceSchema(r).shape)).not.toContain(f.name);
  });

  it("rejects negative or absurd prices", () => {
    const permits = resourceSchema(getResource("permits")!);
    const ok = { state_name: "Tamil Nadu", keywords: ["chennai"], amount: 1500, is_active: true };
    expect(permits.safeParse(ok).success).toBe(true);
    expect(permits.safeParse({ ...ok, amount: -5 }).success).toBe(false);
    const discounts = resourceSchema(getResource("discounts")!);
    const coupon = { name: "Welcome", kind: "flat", value: 500, is_active: true, auto_apply: false };
    expect(discounts.safeParse({ ...coupon, trip_types: ["round_trip", "local"] }).success).toBe(true);
    expect(discounts.safeParse({ ...coupon, trip_types: ["one_way"] }).success).toBe(false);
  });

  it("has no separate price lists: fares are set on each vehicle", () => {
    expect(getResource("fare-rules")).toBeUndefined();
    expect(getResource("local-packages")).toBeUndefined();
    const menu = adminNav("owner").flatMap((g) => g.items.filter((i) => !i.hidden).map(() => g.group));
    expect(menu).not.toContain("Pricing");
  });
});

describe("CMS publishing metadata", () => {
  const page = { type: "route", slug: "bangalore-to-mysore", title: "T", h1: "H", meta_title: "Meta", meta_description: "Desc", canonical_url: null, robots_index: true, robots_follow: false, og_image_url: null, hero_image_url: null, excerpt: null } as unknown as CmsPage;
  it("builds independent per-page metadata and noindexes previews", () => {
    const m = pageMetadata(page);
    expect(m.title).toEqual({ absolute: "Meta" });
    expect(m.robots).toEqual({ index: true, follow: false });
    expect(String(m.alternates?.canonical)).toMatch(/\/bangalore-to-mysore$/);
    expect(pageMetadata(page, { preview: true }).robots).toEqual({ index: false, follow: false });
  });
});

describe("search & export hardening", () => {
  it("escapes PostgREST filter metacharacters", () => {
    expect(escapeSearch("a%b_c,(d).e")).toBe("a\\%b\\_c  d  e");
  });
  it("neutralises CSV formula injection", () => {
    const csv = toCsv(getResource("customers")!, [{ id: "1", full_name: "Asha", email: "=HYPERLINK(\"x\")", created_at: "t" }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
