import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const security = vi.hoisted(() => ({ rateLimit: vi.fn(), assertSameOrigin: vi.fn(), requestMeta: vi.fn() }));
const config = vi.hoisted(() => ({ env: { GOOGLE_MAPS_SERVER_KEY: "server-key" as string | undefined } }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit: security.rateLimit }));
vi.mock("@/lib/security/request", () => ({ assertSameOrigin: security.assertSameOrigin, requestMeta: security.requestMeta }));
vi.mock("@/lib/env", () => config);

const theni = {
  suggestions: [
    { placePrediction: { placeId: "theni-id", text: { text: "Theni, Tamil Nadu, India" }, structuredFormat: { mainText: { text: "Theni" }, secondaryText: { text: "Tamil Nadu, India" } } } },
  ],
};

describe("place search through the server", () => {
  const google = vi.fn();
  beforeEach(() => {
    config.env.GOOGLE_MAPS_SERVER_KEY = "server-key";
    security.assertSameOrigin.mockResolvedValue(undefined);
    security.requestMeta.mockResolvedValue({ ip: "1.2.3.4", userAgent: "" });
    security.rateLimit.mockResolvedValue(true);
    google.mockReset().mockResolvedValue(new Response(JSON.stringify(theni), { status: 200 }));
    vi.stubGlobal("fetch", google);
  });
  afterEach(() => vi.unstubAllGlobals());

  const search = async (input: unknown) => {
    const { POST } = await import("@/app/api/places/route");
    const { NextRequest } = await import("next/server");
    const res = await POST(new NextRequest("http://localhost/api/places", { method: "POST", body: JSON.stringify({ input }), headers: { "content-type": "application/json" } }));
    return { status: res.status, body: (await res.json()) as { suggestions?: unknown[] }, cache: res.headers.get("cache-control") };
  };

  it("asks Google with the server key and returns its places, never cached", async () => {
    const { status, body, cache } = await search("  Theni ");
    expect(status).toBe(200);
    expect(body.suggestions).toEqual([{ label: "Theni, Tamil Nadu, India", main: "Theni", secondary: "Tamil Nadu, India", placeId: "theni-id" }]);
    expect(cache).toBe("no-store");
    const [url, init] = google.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("server-key");
    expect(JSON.parse(init.body as string)).toMatchObject({ input: "Theni", includedRegionCodes: ["in"] });
    expect(security.rateLimit).toHaveBeenCalledWith("places:1.2.3.4", 150, 600);
  });

  it("doesn't ask Google for one letter, for other websites or after too many searches", async () => {
    expect(await search("T")).toMatchObject({ status: 200, body: { suggestions: [] } });
    expect(await search(42)).toMatchObject({ status: 200, body: { suggestions: [] } });
    security.assertSameOrigin.mockRejectedValueOnce(new Error("Cross-origin request rejected"));
    expect((await search("Theni")).status).toBe(403);
    security.rateLimit.mockResolvedValueOnce(false);
    expect((await search("Theni")).status).toBe(429);
    expect(google).not.toHaveBeenCalled();
  });

  it("tells the field when Google isn't set up or doesn't answer, so it shows the short list", async () => {
    config.env.GOOGLE_MAPS_SERVER_KEY = undefined;
    expect((await search("Theni")).status).toBe(503);
    config.env.GOOGLE_MAPS_SERVER_KEY = "server-key";
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    google.mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 403, message: "API key not valid" } }), { status: 403 }));
    expect((await search("Theni")).status).toBe(502);
    google.mockRejectedValueOnce(new Error("timeout"));
    expect((await search("Theni")).status).toBe(502);
    expect(quiet).toHaveBeenCalledTimes(2);
    quiet.mockRestore();
  });

  it("looks up the full postal address of a picked place", async () => {
    const details = { formattedAddress: "Theni, Tamil Nadu 625531, India", addressComponents: [
      { longText: "Theni", types: ["locality"] }, { longText: "Tamil Nadu", types: ["administrative_area_level_1"] },
      { longText: "India", types: ["country"] }, { longText: "625531", types: ["postal_code"] },
    ] };
    google.mockResolvedValueOnce(new Response(JSON.stringify(details), { status: 200 }));
    const { POST } = await import("@/app/api/places/route");
    const { NextRequest } = await import("next/server");
    const ask = (body: unknown) => POST(new NextRequest("http://localhost/api/places", { method: "POST", body: JSON.stringify(body) }));
    const res = await ask({ placeId: "ChIJd3hK6VMTBzsR" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ address: { full: "Theni, Tamil Nadu 625531", street: "", locality: "Theni", region: "Tamil Nadu", postalCode: "625531" } });
    const [url, init] = google.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places/ChIJd3hK6VMTBzsR?languageCode=en");
    expect((init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe("addressComponents,formattedAddress");
    expect((await ask({ placeId: "../../v1/places:autocomplete" })).status).toBe(400);
    expect(google).toHaveBeenCalledTimes(1);
  });
});
