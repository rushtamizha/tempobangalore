import { cn } from "@/lib/utils";
import type { RoadRoute } from "@/modules/fares/distance";
import { ROAD_NETWORK, type Town } from "@/modules/fares/road-table";
import { decodeLine, fitView, googleMap, linePath, placeAt, placeLabels, smoothLine, type MapLabel, type MapView, type XY } from "@/modules/fares/route-map";
import { GoogleMapPicture } from "./google-map-picture";
import { LAND } from "./route-map-land";

/**
 * Drawn at about their size on screen, so names stay readable: one shape for phones and the side column of wide
 * screens, one for tablets, where the map has the whole width.
 */
const SIZES = { narrow: { width: 380, height: 310, pad: 42, text: 11.5 }, wide: { width: 720, height: 400, pad: 60, text: 12.5 } };
type Size = keyof typeof SIZES;
const SHOWN: Record<Size, string> = { narrow: "sm:max-lg:hidden", wide: "max-sm:hidden lg:hidden" };

/** The journey itself: a white-edged blue line that draws itself from the pickup, led by a dot, and a pin at each end. */
function Journey({ d, from, to }: { d: string; from: XY; to: XY }) {
  return (
    <>
      <path d={d} fill="none" stroke="#fff" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="var(--color-brand-200)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} pathLength={1} className="route-line" fill="none" stroke="var(--color-brand-600)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <g className="route-driver" style={{ offsetPath: `path("${d}")` }}>
        <circle r={7.5} fill="var(--color-brand-600)" stroke="#fff" strokeWidth={3} />
      </g>
      <g transform={`translate(${from[0]} ${from[1]})`}>
        <circle r={9} fill="#fff" />
        <circle r={6} fill="var(--pin-pickup)" />
        <circle r={2} fill="#fff" />
      </g>
      <g transform={`translate(${to[0]} ${to[1]})`}>
        <ellipse cy={1} rx={5} ry={2.2} fill="var(--color-ink)" opacity={0.18} />
        <path d="M0 1C-2.2 -5 -10 -9.6 -10 -17.6A10 10 0 0 1 10 -17.6C10 -9.6 2.2 -5 0 1Z" fill="var(--pin-drop)" stroke="#fff" strokeWidth={2} />
        <circle cy={-17.4} r={3.6} fill="#fff" />
      </g>
    </>
  );
}

const outside = (v: MapView, [x, y]: XY) => x < -20 || y < -20 || x > v.width + 20 || y > v.height + 20;
const leg = (a: Town, b: Town) => [a.name, b.name].sort().join();

/** The sea, the land and the roads between towns, without the roads the routes on top already cover. */
export function mapGround(view: MapView, routes: Town[][]) {
  const covered = new Set(routes.flatMap((stops) => stops.slice(1).map((s, i) => leg(stops[i]!, s))));
  const onRoute = new Set(routes.flat());
  const roads = ROAD_NETWORK.filter(([a, b]) => !covered.has(leg(a, b)) && !(outside(view, placeAt(view, a)) && outside(view, placeAt(view, b))));
  const network = roads.map(([a, b]) => linePath([placeAt(view, a), placeAt(view, b)])).join("");
  const nearby = [...new Set(roads.flat())].filter((t) => !onRoute.has(t) && !outside(view, placeAt(view, t)));
  const ground = (
    <>
      <rect width={view.width} height={view.height} fill="#d7e6f7" />
      {LAND.map((outline, i) => (
        <path key={i} d={`${smoothLine(outline.map(([lat, lng]) => placeAt(view, { lat, lng }))).d}Z`} fill="#f3f6fa" stroke="#b5cbe6" strokeWidth={1.5} strokeLinejoin="round" />
      ))}
      <path d={network} fill="none" stroke="#d3dce8" strokeWidth={4.5} strokeLinecap="round" />
      <path d={network} fill="none" stroke="#fff" strokeWidth={2.75} strokeLinecap="round" />
      {nearby.map((t) => { const [x, y] = placeAt(view, t); return <circle key={t.name} cx={x} cy={y} r={2.75} fill="#fff" stroke="#a9b5c7" strokeWidth={1.5} />; })}
    </>
  );
  return { ground, nearby };
}

/** A name on the map: in a white pill for the ends of a trip, plain text for towns on the way and around it. */
export function MapName({ label: l, size, dark }: { label: MapLabel; size: number; dark?: boolean }) {
  return l.strong ? (
    <g>
      <rect x={l.x} y={l.y} width={l.width} height={l.height} rx={l.height / 2} fill="#fff" stroke="var(--color-line)" />
      <text x={l.x + l.width / 2} y={l.y + l.height / 2} dy="0.35em" textAnchor="middle" fontSize={size} fontWeight={600} fill="var(--color-ink)">{l.text}</text>
    </g>
  ) : (
    <text x={l.x + 2} y={l.y + l.height / 2} dy="0.35em" fontSize={size} fontWeight={dark ? 500 : 400} fill={dark ? "#1e293b" : "#6b778b"}
      stroke="#f3f6fa" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">{l.text}</text>
  );
}

/** Our own map of the roads out of Bengaluru, for trips measured with the built-in distance table. */
function DrawnMap({ stops, size, className }: { stops: Town[]; size: Size; className?: string }) {
  const { width, height, pad, text } = SIZES[size];
  const view = fitView(stops, width, height, pad);
  const points = stops.map((s) => placeAt(view, s));
  const { d, along } = smoothLine(points);
  const { ground, nearby } = mapGround(view, [stops]);
  const [from, to] = [stops[0]!, stops[stops.length - 1]!];
  const passed = stops.slice(1, -1);
  const labels = placeLabels([
    { text: from.name, at: points[0]!, strong: true },
    { text: to.name, at: points[points.length - 1]!, strong: true, lift: 22 },
    ...[...passed].sort((a, b) => Number(b.main ?? false) - Number(a.main ?? false)).map((t) => ({ text: t.name, at: placeAt(view, t) })),
    ...nearby.filter((t) => t.main).map((t) => ({ text: t.name, at: placeAt(view, t) })),
  ], view, along, text);
  const named = new Set(passed.map((t) => t.name));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn("block h-auto w-full", className)} role="img" aria-label={`Map of the road from ${from.name} to ${to.name}`}>
      {ground}
      <Journey d={d} from={points[0]!} to={points[points.length - 1]!} />
      {passed.map((t) => { const [x, y] = placeAt(view, t); return <circle key={t.name} cx={x} cy={y} r={2.6} fill="#fff" />; })}
      {labels.map((l) => <MapName key={l.text} label={l} size={text} dark={named.has(l.text)} />)}
    </svg>
  );
}

/** Google's map picture with the journey drawn over it. Google's logo and credits stay visible in the corner. */
function GoogleRoute({ line, size, apiKey, label, className }: { line: string; size: Size; apiKey: string; label: string; className?: string }) {
  const { width, height, pad } = SIZES[size];
  const places = decodeLine(line);
  // Google draws pictures up to 640 pixels wide, at double density.
  const { view, src } = googleMap(fitView(places, Math.min(width, 640), height, pad, 15), apiKey);
  const points = places.map((p) => placeAt(view, p));
  return (
    <GoogleMapPicture src={src} width={view.width} height={view.height} alt={label} className={className}>
      <Journey d={linePath(points)} from={points[0]!} to={points[points.length - 1]!} />
    </GoogleMapPicture>
  );
}

/**
 * The road from the pickup to the destination with a line drawn along it. Null when there is nothing to draw it on:
 * Google measured the trip but its map can't be shown.
 */
export function RouteMap({ route, label }: { route: RoadRoute; label: string }) {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
  const sizes = Object.keys(SIZES) as Size[];
  if (route.source === "google") {
    return route.line && key ? sizes.map((size) => <GoogleRoute key={size} line={route.line!} size={size} apiKey={key} label={label} className={SHOWN[size]} />) : null;
  }
  return sizes.map((size) => <DrawnMap key={size} stops={route.stops} size={size} className={SHOWN[size]} />);
}
