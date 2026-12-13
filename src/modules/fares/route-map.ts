/*
 * The geometry behind the route map, with no drawing in it: where each place falls on the picture, a smooth line
 * through the towns on the way, and names that don't run into each other or the line. The same projection as Google's
 * maps, so a line drawn over a Google map picture lands on the road.
 */

export interface LatLng { lat: number; lng: number }
export type XY = [x: number, y: number];
/** A picture of part of the map: its size in pixels, what is at its centre and how far in it is. */
export interface MapView { width: number; height: number; scale: number; cx: number; cy: number }

const TILE = 256;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Web Mercator, with the whole world from 0 to 1 both ways. */
function world({ lat, lng }: LatLng): XY {
  const s = Math.sin((lat * Math.PI) / 180);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

/** Where a place falls on the picture, in pixels from its top left corner. */
export function placeAt(v: MapView, p: LatLng): XY {
  const [x, y] = world(p);
  return [tenth((x - v.cx) * v.scale + v.width / 2), tenth((y - v.cy) * v.scale + v.height / 2)];
}

/** The closest view that keeps every place at least `pad` pixels from the edge, but no closer than `maxZoom`. */
export function fitView(places: LatLng[], width: number, height: number, pad: number, maxZoom = 9.5): MapView {
  const pts = places.map(world);
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - pad * 2) / (right - left || 1e-9), (height - pad * 2) / (bottom - top || 1e-9), TILE * 2 ** maxZoom);
  return { width, height, scale, cx: (left + right) / 2, cy: (top + bottom) / 2 };
}

const STATIC_MAP_STYLE = ["feature:poi|visibility:off", "feature:transit|visibility:off", "feature:road|element:labels.icon|visibility:off", "saturation:-35|lightness:8"];

/** The same view as a Google map picture. Google only has whole zoom levels, so the view steps out to the next one. */
export function googleMap(view: MapView, key: string): { view: MapView; src: string } {
  const zoom = Math.max(4, Math.min(15, Math.floor(Math.log2(view.scale / TILE))));
  const lng = view.cx * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * view.cy))) * 180) / Math.PI;
  const q = new URLSearchParams({ center: `${lat.toFixed(6)},${lng.toFixed(6)}`, zoom: String(zoom), size: `${view.width}x${view.height}`, scale: "2", region: "in", language: "en", key });
  for (const s of STATIC_MAP_STYLE) q.append("style", s);
  return { view: { ...view, scale: TILE * 2 ** zoom }, src: `https://maps.googleapis.com/maps/api/staticmap?${q}` };
}

/** Google's encoded route line as places. */
export function decodeLine(encoded: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let shift = 0, value = 0, byte = 0;
    do {
      byte = encoded.charCodeAt(i++) - 63;
      value |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && i < encoded.length);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < encoded.length) {
    lat += next();
    lng += next();
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}

/** Straight lines through the points, as an SVG path. */
export const linePath = (pts: XY[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

/** A smooth road through the points (Catmull-Rom curves), and points along it for keeping names off the line. */
export function smoothLine(pts: XY[]): { d: string; along: XY[] } {
  if (pts.length < 3) return { d: linePath(pts), along: spread(pts) };
  let d = `M${pts[0]![0]} ${pts[0]![1]}`;
  const along: XY[] = [pts[0]!];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [pts[i - 1] ?? pts[i]!, pts[i]!, pts[i + 1]!, pts[i + 2] ?? pts[i + 1]!];
    const c1: XY = [tenth(b[0] + (c[0] - a[0]) / 6), tenth(b[1] + (c[1] - a[1]) / 6)];
    const c2: XY = [tenth(c[0] - (e[0] - b[0]) / 6), tenth(c[1] - (e[1] - b[1]) / 6)];
    d += `C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${c[0]} ${c[1]}`;
    for (let s = 1; s <= 10; s++) {
      const t = s / 10, u = 1 - t;
      along.push([0, 1].map((k) => u ** 3 * b[k]! + 3 * u * u * t * c1[k]! + 3 * u * t * t * c2[k]! + t ** 3 * c[k]!) as XY);
    }
  }
  return { d, along };
}

/** Points every few pixels along straight lines. */
function spread(pts: XY[]): XY[] {
  return pts.flatMap((p, i) => {
    const q = pts[i + 1];
    if (!q) return [p];
    const steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8));
    return Array.from({ length: steps }, (_, s): XY => [p[0] + ((q[0] - p[0]) * s) / steps, p[1] + ((q[1] - p[1]) * s) / steps]);
  });
}

export interface MapLabel { text: string; x: number; y: number; width: number; height: number; strong: boolean }

/**
 * A spot for each name beside its place: right, left, below or above, whichever keeps it inside the picture, clear of
 * the names already there and off the route. A name with no such spot is left out, unless it is `strong` (the ends of
 * a trip), which goes where it covers the least of the route and of the other places. `lift` is how far the place's
 * own marker stands above it, for a pin. Give the most important names first.
 */
export function placeLabels(names: { text: string; at: XY; strong?: boolean; lift?: number }[], view: MapView, route: XY[], size = 12): MapLabel[] {
  type Box = Pick<MapLabel, "x" | "y" | "width" | "height">;
  const placed: MapLabel[] = [];
  const hits = (a: Box, b: Box, gap: number) =>
    a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
  const covers = (b: Box, [px, py]: XY, gap: number) => px > b.x - gap && px < b.x + b.width + gap && py > b.y - gap && py < b.y + b.height + gap;
  for (const { text, at: [x, y], strong = false, lift = 0 } of names) {
    const width = tenth(text.length * size * 0.56 + (strong ? 18 : 4));
    const height = strong ? size + 12 : size + 4;
    const gap = strong ? 14 : 8;
    // Below and above can slide sideways, so a place near the edge still gets its name.
    const centred = Math.max(6, Math.min(x - width / 2, view.width - 6 - width));
    const beside = y - (lift + height) / 2;
    const spots: XY[] = [[x + gap, beside], [x - gap - width, beside], [centred, y + gap], [centred, y - lift - gap - height]];
    const inside = spots.map(([sx, sy]) => ({ x: tenth(sx), y: tenth(sy), width, height }))
      .filter((b) => b.x >= 6 && b.y >= 6 && b.x + width <= view.width - 6 && b.y + height <= view.height - 6);
    const onRoute = (b: Box) => route.filter((p) => covers(b, p, 3)).length;
    // Hiding another place is worse than hiding a short stretch of the road to it.
    const cost = (b: Box) => onRoute(b) + 8 * names.filter((n) => n.text !== text && covers(b, n.at, 7)).length;
    const clear = inside.filter((b) => !placed.some((p) => hits(b, p, 4)) && (strong || !onRoute(b))).sort((a, b) => cost(a) - cost(b));
    const spot = clear[0] ?? (strong ? inside[0] : undefined);
    if (spot) placed.push({ text, strong, ...spot });
  }
  return placed;
}
