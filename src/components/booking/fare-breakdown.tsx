import { Check, Info, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn, formatINR } from "@/lib/utils";
import type { FareResult } from "@/modules/fares/engine";

/** "Driver bata (₹600 a day)" becomes "Driver bata" and "₹600 a day", so the amounts line up on the right. */
function withDetail(item: string): [string, string | null] {
  const m = /^(.+?)\s*\(([^()]+)\)$/.exec(item.trim());
  return m ? [m[1]!, m[2]!] : [item, null];
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="flex gap-2 text-xs leading-relaxed text-muted"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />{children}</p>
);

function Row({ label, note, value, className }: { label: string; note?: string; value: string; className?: string }) {
  return (
    <tr className={className}>
      <th scope="row" className="py-2.5 pr-4 text-left align-top font-normal">
        {label}
        {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
      </th>
      <td className="py-2.5 text-right align-top font-medium whitespace-nowrap tabular-nums">{value}</td>
    </tr>
  );
}

/**
 * How a fare is worked out, and what it covers. The same breakdown shows on a vehicle's results card, on the review
 * step, on the booking page and in the admin. It lays itself out by the room it has: the sums and the
 * included / not included lists side by side when wide, one under the other when narrow.
 * `listHeading` keeps the headings in order under the page's own (h4 inside a vehicle card titled with h3).
 */
export function FareBreakdown({ fare, showLists = true, listHeading: Heading = "h3" }: {
  fare: FareResult;
  showLists?: boolean;
  listHeading?: "h3" | "h4";
}) {
  if (fare.kind === "quote" && fare.rate) {
    const { perKm, minimumKm, minimumTotal, taxPercent } = fare.rate;
    return (
      <div className="space-y-3 text-sm">
        <div className="flex items-end justify-between gap-4 rounded-2xl bg-brand-50 p-4">
          <div>
            <p className="font-semibold text-brand-900">{minimumTotal ? "Fare from" : "Rate"}</p>
            <p className="mt-0.5 text-brand-900/80">{minimumKm ? `${formatINR(perKm)} a km, for at least ${minimumKm} km` : "Road distance to be confirmed"}</p>
          </div>
          <p className="font-display text-2xl font-extrabold text-brand-900 tabular-nums">{minimumTotal ? formatINR(minimumTotal) : `${formatINR(perKm)}/km`}</p>
        </div>
        <Note>We confirm the road distance to your destination and back. {minimumKm ? `If it is more than ${minimumKm} km, each extra km is ${formatINR(perKm)}.` : `The fare is that distance at ${formatINR(perKm)} a km.`}{taxPercent > 0 ? ` GST of ${taxPercent}% is added.` : ""}</Note>
        <Note>Driver bata, toll, parking and state permit are not included.</Note>
      </div>
    );
  }
  if (fare.kind === "quote") {
    return (
      <div className="rounded-2xl bg-brand-50 p-4 text-sm">
        <p className="font-semibold text-brand-900">Request Custom Quote</p>
        <p className="mt-1 text-brand-900/80">{fare.reason}. Submit your request and our team will send an accurate price, with no obligation.</p>
      </div>
    );
  }

  const lists = showLists && (fare.inclusions.length > 0 || fare.exclusions.length > 0);
  return (
    <div className="@container text-sm text-ink">
      <div className={cn("grid grid-cols-1 gap-5", lists && "@2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @2xl:gap-0")}>
        <div className={cn("space-y-3", lists && "@2xl:pr-6")}>
          <table className="w-full">
            <caption className="sr-only">Fare breakdown</caption>
            <tbody className="divide-y divide-line/70 [&>tr:first-child>*]:pt-0">
              {fare.distanceKm != null && <Row label="Distance by road" note="One way, to your destination" value={`${fare.distanceKm} km`} />}
              {fare.lines.map((l) => <Row key={l.label} label={l.label} note={l.formula} value={formatINR(l.amount)} />)}
              {fare.discount && (
                <Row className="text-emerald-700" label={`Discount · ${fare.discount.label}${fare.discount.code ? ` (${fare.discount.code})` : ""}`}
                  value={`− ${formatINR(fare.discount.amount)}`} />
              )}
              {fare.tax > 0 && <Row label="GST" note={`${fare.taxPercent}% on ${formatINR(fare.taxableAmount)}`} value={formatINR(fare.tax)} />}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink/15">
                <th scope="row" className="pt-3 text-left text-[15px] font-semibold">Estimated total</th>
                <td className="pt-3 text-right font-display text-xl font-extrabold whitespace-nowrap tabular-nums">{formatINR(fare.total)}</td>
              </tr>
            </tfoot>
          </table>
          {fare.notes.map((n) => <Note key={n}>{n}</Note>)}
          {fare.extraHourRate && <Note>Extra hours charged at {formatINR(fare.extraHourRate)}/hr.</Note>}
        </div>

        {lists && (
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 border-t border-line/70 pt-5 @md:grid-cols-2 @2xl:grid-cols-1 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-6">
            {fare.inclusions.length > 0 && (
              <div>
                <Heading className="mb-2 font-sans text-[13px] font-semibold text-ink">Included</Heading>
                <ul className="space-y-1.5">
                  {fare.inclusions.map((i) => (
                    <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />{i}</li>
                  ))}
                </ul>
              </div>
            )}
            {fare.exclusions.length > 0 && (
              <div>
                <Heading className="mb-2 font-sans text-[13px] font-semibold text-ink">Not included</Heading>
                <ul className="space-y-1.5">
                  {fare.exclusions.map((x) => {
                    const [label, detail] = withDetail(x);
                    return (
                      <li key={x} className="flex gap-2 text-ink/80">
                        <X className="mt-0.5 size-4 shrink-0 text-rose-500" aria-hidden />
                        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                          <span>{label}</span>
                          {detail && <span className="text-xs text-muted tabular-nums">{detail}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
