import { AlertCircle, MessageCircle, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn, formatDateTime } from "@/lib/utils";
import { whatsappLink } from "@/modules/crm/shared";

/* eslint-disable @typescript-eslint/no-explicit-any -- journey JSON from the website */

/*
 * Small pieces shared by the admin lists: relative dates, the route of a trip, the Call / WhatsApp buttons,
 * the flag shown under a status and the empty state.
 */

const IST = 330 * 60_000;
const istDay = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);

/** "Today, 5:00 am", "Tomorrow, 6:00 am", "Yesterday, 1:45 pm", otherwise the full date. */
export function whenLabel(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((Date.parse(istDay(d)) - Date.parse(istDay(new Date()))) / 86_400_000);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return diff === 0 ? `Today, ${time}` : diff === 1 ? `Tomorrow, ${time}` : diff === -1 ? `Yesterday, ${time}` : formatDateTime(iso);
}

/** For dates without a time, like a payment date: "Today", "Yesterday", "Tomorrow", otherwise "12 Dec 2026". */
export function dayLabel(date: string, relative = true) {
  const diff = Math.round((Date.parse(date) - Date.parse(istDay(new Date()))) / 86_400_000);
  if (relative && diff === 0) return "Today";
  if (relative && diff === -1) return "Yesterday";
  if (relative && diff === 1) return "Tomorrow";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** First part of a place name; "Current location (13.11, 80.27)" becomes "Current location". */
export const placeName = (p: any) => (p && typeof p === "object" && "label" in p ? String(p.label).replace(/\s*\(.*$/, "").split(",")[0]!.trim() : "");

/** "Koramangala → Mysuru", "BLR T1 → Indiranagar", or the pickup and package for local trips. */
export function routeOf(j: any) {
  if (!j) return "";
  if (j.tripType === "airport") {
    const airport = [j.airportCode, j.terminal].filter(Boolean).join(" ");
    return j.direction === "drop" ? `${placeName(j.location)} → ${airport}` : `${airport} → ${placeName(j.location)}`;
  }
  if (j.tripType === "local") {
    const [h, k] = String(j.packageKey ?? "").split("-");
    return [placeName(j.pickup), h ? `${h} hrs / ${k} km` : ""].filter(Boolean).join(" · ");
  }
  const to = placeName(j.destination);
  return to ? `${placeName(j.pickup)} → ${to}` : placeName(j.pickup);
}

export type RouteStop = { label: string; place: string; area?: string };
/** A trip's stops for the quick-view sheets: plain data, so a server page can build it for a client list. */
export type TripRoute = { type: string; stops: RouteStop[]; note?: string };

/** "Majestic, Bengaluru, Karnataka" → "Majestic" with "Bengaluru, Karnataka" under it. */
function stop(label: string, p: any): RouteStop | null {
  const full = p && typeof p === "object" && "label" in p ? String(p.label).replace(/\s*\(.*$/, "").trim() : "";
  if (!full) return null;
  const [place, ...rest] = full.split(",");
  return { label, place: place!.trim(), area: rest.join(",").trim() || undefined };
}

/** Pickup and drop of a website journey, in order, for the Trip block of a quick-view sheet. */
export function tripRoute(j: any, type: string): TripRoute | null {
  if (!j) return null;
  let stops: (RouteStop | null)[];
  let note: string | undefined;
  if (j.tripType === "airport") {
    const airport: RouteStop = { label: "", place: `${j.airportCode || "City"} airport`, area: j.terminal || undefined };
    stops = j.direction === "drop" ? [stop("Pickup", j.location), { ...airport, label: "Drop" }] : [{ ...airport, label: "Pickup" }, stop("Drop", j.location)];
  } else if (j.tripType === "local") {
    const [h, k] = String(j.packageKey ?? "").split("-");
    stops = [stop("Pickup", j.pickup)];
    if (h && k) note = `${h} hrs / ${k} km package`;
  } else {
    stops = [stop("Pickup", j.pickup), stop(j.tripType === "round_trip" ? "Destination" : "Drop", j.destination)];
    if (j.tripType === "round_trip") note = "Returns to the pickup point";
  }
  const kept = stops.filter((s): s is RouteStop => Boolean(s));
  return kept.length ? { type, stops: kept, note } : null;
}

/**
 * The Trip block of a quick-view sheet: the trip type, then pickup and drop as a short route (green dot for the pickup,
 * red for where it ends), then dates. Easier to read than "A → B" squeezed into one right-aligned line.
 */
export function SheetTrip({ route, rows = [] }: { route: TripRoute; rows?: { label: string; value: ReactNode }[] }) {
  const shown = rows.filter((r) => r.value !== null && r.value !== undefined && r.value !== "");
  return (
    <section className="mb-5 last:mb-0">
      <h3 className="mb-2 text-xs font-medium text-muted">Trip</h3>
      <div className="rounded-xl border border-line">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-line px-3.5 py-2.5 text-sm">
          <span className="font-semibold text-ink">{route.type}</span>
          {route.note && <span className="text-xs text-muted">{route.note}</span>}
        </div>
        <ol className="px-3.5 pt-3">
          {route.stops.map((s, i) => {
            const last = i === route.stops.length - 1;
            return (
              <li key={`${s.label}-${i}`} className="flex gap-3">
                <span className="flex w-2.5 shrink-0 flex-col items-center" aria-hidden>
                  <span className={cn("mt-[5px] size-2.5 rounded-full ring-4", i === 0 ? "bg-emerald-500 ring-emerald-100" : "bg-rose-500 ring-rose-100")} />
                  {!last && <span className="my-1.5 w-px flex-1 bg-line" />}
                </span>
                <div className={cn("min-w-0 flex-1", last ? "pb-3" : "pb-4")}>
                  <p className="text-xs text-muted">{s.label}</p>
                  <p className="text-sm font-medium text-ink [overflow-wrap:anywhere]">{s.place}</p>
                  {s.area && <p className="text-xs text-muted [overflow-wrap:anywhere]">{s.area}</p>}
                </div>
              </li>
            );
          })}
        </ol>
        {shown.length > 0 && (
          <dl className="divide-y divide-line border-t border-line">
            {shown.map((r) => (
              <div key={r.label} className="flex items-start justify-between gap-4 px-3.5 py-2.5 text-sm">
                <dt className="shrink-0 text-muted">{r.label}</dt>
                <dd className="min-w-0 text-right text-ink [overflow-wrap:anywhere]">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

const iconBtn = "grid size-8 place-items-center rounded-lg border transition-colors";

/** Call and WhatsApp buttons for a row; they sit above the row's stretched link. */
export function ContactButtons({ name, phone, message }: { name: string; phone: string | null | undefined; message: string }) {
  if (!phone) return <span />;
  return (
    <div className="relative z-10 flex shrink-0 gap-1.5">
      <a href={`tel:${phone.replace(/\s/g, "")}`} aria-label={`Call ${name}`} title="Call" className={`${iconBtn} border-line text-muted hover:border-ink/20 hover:text-ink`}>
        <Phone className="size-4" aria-hidden />
      </a>
      <a href={whatsappLink(phone, message)} target="_blank" rel="noopener" aria-label={`WhatsApp ${name}`} title="WhatsApp"
        className={`${iconBtn} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}>
        <MessageCircle className="size-4" aria-hidden />
      </a>
    </div>
  );
}

/** A short warning under a status, like "Trip date passed". */
export function RowFlag({ tone = "red", children }: { tone?: "red" | "amber"; children: ReactNode }) {
  return (
    <span className={cn("mt-1 flex items-center gap-1 text-[11px] font-medium", tone === "red" ? "text-red-700" : "text-amber-700")}>
      <AlertCircle className="size-3 shrink-0" aria-hidden />{children}
    </span>
  );
}

/** Call and WhatsApp as labelled buttons, for the top of a quick-view sheet. */
export function SheetContact({ phone, message }: { phone: string | null | undefined; message: string }) {
  if (!phone) return null;
  return (
    <>
      <Button asChild variant="outline" size="sm"><a href={`tel:${phone.replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>
      <Button asChild variant="success" size="sm"><a href={whatsappLink(phone, message)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>
    </>
  );
}

/** What a list shows when nothing matches: an icon, one line on why, and an optional way out. */
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-14 text-center">
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-surface ring-1 ring-line [&_svg]:size-5 [&_svg]:text-muted">{icon}</span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-xs text-muted">{text}</p>}
      {action}
    </div>
  );
}
