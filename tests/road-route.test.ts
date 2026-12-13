import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_SUGGESTIONS } from "@/components/booking/place-suggestions";
import { TABLE_DESTINATIONS, tableRoute, TOWNS } from "@/modules/fares/road-table";
import { decodeLine, fitView, googleMap, placeAt, placeLabels, smoothLine } from "@/modules/fares/route-map";

// A cache that works like Next's: a value is kept, a thrown error is not.
const kept = new Map<string, unknown>();
vi.mock("next/cache", () => ({
  unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    const k = JSON.stringify(a);
    if (!kept.has(k)) kept.set(k, await fn(...a));
    return kept.get(k) as R;
  },
}));
const env = vi.hoisted(() => ({ GOOGLE_MAPS_SERVER_KEY: undefined as string | undefined }));
vi.mock("@/lib/env", () => ({ env }));

const home = "Koramangala, Bengaluru, Karnataka, India";

describe("built-in road distances", () => {
  it("knows the trip to Chennai, with the towns on the way", () => {
    const r = tableRoute(home, "Chennai, Tamil Nadu, India")!;
    expect(r.km).toBe(341);
    expect(r.stops.map((s) => s.name)).toEqual(["Bengaluru", "Hosur", "Krishnagiri", "Vaniyambadi", "Vellore", "Kanchipuram", "Sriperumbudur", "Chennai"]);
  });

  it("works from the other end too", () => {
    const r = tableRoute("Marina Beach, Chennai", "Whitefield, Bangalore")!;
    expect(r.km).toBe(341);
    expect(r.stops[0]!.name).toBe("Chennai");
    expect(r.stops.at(-1)!.name).toBe("Bengaluru");
  });

  it("covers every outstation place the form suggests", () => {
    const out = LOCAL_SUGGESTIONS.map((s) => s.label).filter((l) => !/Bengaluru/.test(l));
    expect(out.filter((l) => !tableRoute(home, l))).toEqual([]);
  });

  it("doesn't take a Bengaluru street for the town it is named after", () => {
    expect(tableRoute("MG Road, Bengaluru", "Mysore Road, Bengaluru")).toBeNull();
    expect(tableRoute("Indiranagar", "Hosur Main Road")).toBeNull();
    expect(tableRoute(home, "Salem Street, Vellore")?.km).toBe(205);
  });

  it("gives no distance when it isn't sure", () => {
    expect(tableRoute(home, "Ooty and Coonoor")).toBeNull(); // two places
    expect(tableRoute(home, "Sabarimala, Kerala")).toBeNull(); // not in the table
    expect(tableRoute("Mysuru", "Ooty")).toBeNull(); // neither end is Bengaluru
    expect(tableRoute(home, "Jayanagar, Bengaluru")).toBeNull(); // inside the city
  });

  it("has distances a little longer than the straight lines between the towns", () => {
    const rad = Math.PI / 180;
    const line = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
      12742 * Math.asin(Math.sqrt(Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2));
    for (const { key, km, via } of TABLE_DESTINATIONS) {
      const towns = ["bengaluru", ...via, key].map((k) => TOWNS[k]!);
      const ratio = km / towns.slice(1).reduce((sum, t, i) => sum + line(towns[i]!, t), 0);
      expect(ratio, key).toBeGreaterThan(1.02);
      expect(ratio, key).toBeLessThan(1.32);
    }
  });
});

describe("choosing between Google and the table", () => {
  const trip = [{ label: home }, { label: "Chennai, Tamil Nadu" }] as const;
  const google = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
  const route = { routes: [{ distanceMeters: 346_400, duration: "22260s", polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC" } }] };
  const fetchMock = vi.fn();
  /** A fresh copy of the module, so a pause from one test doesn't reach the next. */
  const load = async () => { vi.resetModules(); return (await import("@/modules/fares/distance")).roadRoute; };

  beforeEach(() => { kept.clear(); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_KEY", "browser"); env.GOOGLE_MAPS_SERVER_KEY = "server"; });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("uses Google's distance, time and line when it answers, and remembers them", async () => {
    fetchMock.mockResolvedValue(google(200, route));
    const roadRoute = await load();
    expect(await roadRoute(...trip)).toEqual({ km: 346, minutes: 371, source: "google", line: "_p~iF~ps|U_ulLnnqC", stops: [] });
    await roadRoute(...trip);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the table when Google refuses the key, and stops asking for a while", async () => {
    fetchMock.mockImplementation(async (url: unknown) => (String(url).includes("routes.googleapis") ? google(403, {}) : google(200, { status: "REQUEST_DENIED" })));
    const roadRoute = await load();
    expect(await roadRoute(...trip)).toMatchObject({ km: 341, minutes: null, source: "table", line: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await roadRoute(...trip)).toMatchObject({ source: "table" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(kept.size).toBe(0);
  });

  it("asks Google about places the table doesn't know, and says nothing if neither knows", async () => {
    fetchMock.mockResolvedValueOnce(google(200, {})).mockResolvedValueOnce(google(200, { status: "OK", rows: [{ elements: [{ status: "OK", distance: { value: 612_000 }, duration: { value: 43_200 } }] }] }));
    const roadRoute = await load();
    expect(await roadRoute(trip[0], { label: "Pamba, Kerala" })).toMatchObject({ km: 612, minutes: 720, source: "google", line: null });
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await roadRoute(trip[0], { label: "Kolli Hills" })).toBeNull();
  });

  it("keeps to the table without the website's own Maps key, so Google's distance never sits beside our own map", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_KEY", "");
    const roadRoute = await load();
    expect(await roadRoute(...trip)).toMatchObject({ km: 341, source: "table" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("route map geometry", () => {
  const blr = TOWNS.bengaluru!, maa = TOWNS.chennai!;

  it("keeps every place inside the picture", () => {
    for (const { key, via } of TABLE_DESTINATIONS) {
      const towns = ["bengaluru", ...via, key].map((k) => TOWNS[k]!);
      const view = fitView(towns, 380, 310, 42);
      for (const [x, y] of towns.map((t) => placeAt(view, t))) {
        expect(x, key).toBeGreaterThanOrEqual(41); expect(x, key).toBeLessThanOrEqual(339);
        expect(y, key).toBeGreaterThanOrEqual(41); expect(y, key).toBeLessThanOrEqual(269);
      }
    }
  });

  it("lines up with Google's map picture at a whole zoom level", () => {
    const { view, src } = googleMap(fitView([blr, maa], 640, 400, 60, 15), "KEY");
    const q = new URL(src).searchParams;
    const zoom = Number(q.get("zoom"));
    expect(Number.isInteger(zoom)).toBe(true);
    // The centre Google is asked for lands in the middle of the picture.
    const [lat, lng] = q.get("center")!.split(",").map(Number);
    const [cx, cy] = placeAt(view, { lat: lat!, lng: lng! });
    expect(cx).toBeCloseTo(320, 0); expect(cy).toBeCloseTo(200, 0);
    // Google's maps are 256 × 2^zoom pixels around the world.
    const [x1] = placeAt(view, { lat: 0, lng: 77 }), [x2] = placeAt(view, { lat: 0, lng: 78 });
    expect(x2 - x1).toBeCloseTo((256 * 2 ** zoom) / 360, 0);
    expect(q.get("size")).toBe("640x400");
  });

  it("reads Google's encoded line", () => {
    expect(decodeLine("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]);
  });

  it("draws a smooth line that passes through every town", () => {
    const { d, along } = smoothLine([[0, 0], [10, 20], [30, 10]]);
    expect(d).toMatch(/^M0 0C.+10 20C.+30 10$/);
    expect(along).toContainEqual([10, 20]);
    expect(along.at(-1)).toEqual([30, 10]);
  });

  it("keeps names apart, inside the picture and off the route, and always names both ends", () => {
    const view = fitView([blr, maa], 380, 310, 42);
    const at = placeAt(view, blr);
    const labels = placeLabels([
      { text: "Bengaluru", at, strong: true }, { text: "Chennai", at: placeAt(view, maa), strong: true },
      ...["One", "Two", "Three", "Four", "Five"].map((text) => ({ text, at })),
    ], view, []);
    expect(labels.filter((l) => l.strong).map((l) => l.text)).toEqual(["Bengaluru", "Chennai"]);
    for (const [i, a] of labels.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(6); expect(a.x + a.width).toBeLessThanOrEqual(374);
      for (const b of labels.slice(i + 1)) expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
    }
  });

  it("puts a name where it hides neither another place nor its own pin", () => {
    const view = fitView([blr, maa], 380, 310, 42);
    const [name] = placeLabels([{ text: "Tirupati", at: [150, 150], strong: true }, { text: "Chennai", at: [190, 152], strong: true }], view, []);
    expect(name!.x + name!.width).toBeLessThan(150); // Chennai is where the name would go first
    // A road on both sides leaves only the spots over and under the pin.
    const road = Array.from({ length: 30 }, (_, i): [number, number] => [10 + i * 12, 140]);
    const [goa] = placeLabels([{ text: "Goa", at: [150, 150], strong: true, lift: 22 }], view, road);
    expect(goa!.y >= 154 || goa!.y + goa!.height <= 122).toBe(true);
  });
});
