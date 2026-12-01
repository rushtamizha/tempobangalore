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
