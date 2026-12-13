import { Check, Info, X } from "lucide-react";
import { formatINR } from "@/lib/utils";
import type { FareResult } from "@/modules/fares/engine";

export function FareBreakdown({ fare, showLists = true }: { fare: FareResult; showLists?: boolean }) {
  if (fare.kind === "quote") {
    return (
      <div className="rounded-2xl bg-brand-50 p-4 text-sm">
        <p className="font-semibold text-brand-900">Request Custom Quote</p>
        <p className="mt-1 text-brand-900/80">{fare.reason}. Submit your request and our team will send an accurate price, with no obligation.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 text-sm">
      <table className="w-full">
        <caption className="sr-only">Fare breakdown</caption>
        <tbody className="divide-y divide-line">
          {fare.distanceKm != null && (
            <tr>
              <th scope="row" className="py-2 text-left font-normal">Distance by road<span className="block text-xs text-muted">One way, to your destination</span></th>
              <td className="py-2 text-right font-medium">{fare.distanceKm} km</td>
            </tr>
          )}
          {fare.lines.map((l) => (
            <tr key={l.label}>
              <th scope="row" className="py-2 text-left font-normal">{l.label}{l.formula && <span className="block text-xs text-muted">{l.formula}</span>}</th>
              <td className="py-2 text-right font-medium">{formatINR(l.amount)}</td>
            </tr>
          ))}
          {fare.discount && (
            <tr className="text-emerald-700">
              <th scope="row" className="py-2 text-left font-normal">Discount · {fare.discount.label}{fare.discount.code && ` (${fare.discount.code})`}</th>
              <td className="py-2 text-right font-medium">− {formatINR(fare.discount.amount)}</td>
            </tr>
          )}
          {fare.tax > 0 && (
            <tr>
              <th scope="row" className="py-2 text-left font-normal">GST ({fare.taxPercent}% on {formatINR(fare.taxableAmount)})</th>
              <td className="py-2 text-right font-medium">{formatINR(fare.tax)}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink/10">
            <th scope="row" className="pt-3 text-left font-display text-base font-bold">Estimated total</th>
            <td className="pt-3 text-right font-display text-xl font-extrabold">{formatINR(fare.total)}</td>
          </tr>
        </tfoot>
      </table>
      {fare.notes.map((n) => <p key={n} className="flex gap-2 text-xs text-muted"><Info className="size-3.5 shrink-0" aria-hidden />{n}</p>)}
      {fare.extraHourRate && <p className="flex gap-2 text-xs text-muted"><Info className="size-3.5 shrink-0" aria-hidden />Extra hours charged at {formatINR(fare.extraHourRate)}/hr.</p>}
      {showLists && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><h3 className="mb-2 font-sans text-sm font-semibold">Included</h3>
            <ul className="space-y-1">{fare.inclusions.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 text-emerald-600" aria-hidden />{i}</li>)}</ul></div>
          <div><h3 className="mb-2 font-sans text-sm font-semibold">Not included</h3>
            <ul className="space-y-1">{fare.exclusions.map((i) => <li key={i} className="flex gap-2 text-muted"><X className="mt-0.5 size-4 text-red-500" aria-hidden />{i}</li>)}</ul></div>
        </div>
      )}
    </div>
  );
}
