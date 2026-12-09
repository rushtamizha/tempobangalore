import { cn } from "@/lib/utils";

/** The milestones a booking passes on its way from the first call to the last rupee. */
const STEPS = ["Enquiry", "Quotation", "Advance", "Vehicle", "Trip", "Paid"] as const;
/** The ticket's booking has its advance in and waits for a vehicle. */
const CURRENT = 3;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * One booking drawn as a trip ticket for the sign-in page: its route from pickup to drop, and the steps it has
 * passed on the way to final payment. Decorative, so screen readers skip it. The reference carries today's date
 * and the trip falls on the coming Sunday, so the ticket never looks stale.
 */
export function TripTicket({ now = new Date() }: { now?: Date }) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const reference = `TIB${String(ist.getUTCFullYear()).slice(2)}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}00021`;
  const trip = new Date(ist.getTime() + ((7 - ist.getUTCDay()) % 7 || 7) * 86_400_000);
  const part = (o: Intl.DateTimeFormatOptions) => trip.toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
  const day = `${part({ weekday: "short" })}, ${trip.getUTCDate()} ${part({ month: "short" })}`;

  return (
    <div aria-hidden className="w-full max-w-[25rem] rounded-2xl bg-white text-ink shadow-[0_16px_32px_-8px_rgb(2_6_23/0.55),0_1px_2px_rgb(2_6_23/0.3)]">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">Booking <span className="ml-1 font-mono text-[13px] text-ink tabular-nums">{reference}</span></p>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
            <span className="size-1.5 rounded-full bg-emerald-500" />Advance paid
          </span>
        </div>
        <div className="mt-6 flex items-end gap-3">
          <div>
            <p className="text-[15px] leading-5 font-medium">Bengaluru</p>
            <p className="mt-0.5 text-xs text-muted tabular-nums">6:00 AM</p>
          </div>
          {/* The route line: pickup ring, the road ahead, drop dot. */}
          <div className="relative mb-[22px] flex flex-1 items-center gap-1.5">
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 font-mono text-[11px] text-muted tabular-nums">145 km</span>
            <span className="size-2 shrink-0 rounded-full border-2 border-brand-600" />
            <span className="flex-1 border-t-2 border-dashed border-slate-300" />
            <span className="size-2 shrink-0 rounded-full bg-brand-600" />
          </div>
          <div className="text-right">
            <p className="text-[15px] leading-5 font-medium">Mysuru</p>
            <p className="mt-0.5 text-xs text-muted tabular-nums">9:30 AM</p>
          </div>
        </div>
        <p className="mt-4 text-[13px] text-muted">{day} · Tempo Traveller, 12 seats · 9 guests</p>
      </div>
      <div className="relative border-t border-dashed border-slate-300">
        {/* The notches: the sign-in panel's own colour showing at both ends of the perforation. */}
        <span className="absolute -top-2 -left-2 size-4 rounded-full bg-[#0b1220]" />
        <span className="absolute -top-2 -right-2 size-4 rounded-full bg-[#0b1220]" />
        <ol className="grid grid-cols-6 px-3 py-4">
          {STEPS.map((step, i) => (
            <li key={step} className="relative flex flex-col items-center gap-2">
              {i > 0 && (
                <span className={cn("absolute top-[5px] right-1/2 w-full",
                  i <= CURRENT ? "h-0.5 bg-brand-600" : "border-t-2 border-dashed border-slate-300")} />
              )}
              <span className={cn("relative size-3 rounded-full",
                i < CURRENT ? "bg-brand-600"
                  : i === CURRENT ? "border-2 border-brand-600 bg-white ring-4 ring-brand-100"
                    : "border-2 border-slate-300 bg-white")} />
              <span className={cn("text-[11px] leading-4", i === CURRENT ? "font-medium text-ink" : i < CURRENT ? "text-muted" : "text-slate-400")}>{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
