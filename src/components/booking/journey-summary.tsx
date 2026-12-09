"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { describeJourney } from "@/modules/bookings/describe";
import type { Journey } from "@/modules/bookings/schemas";
import type { Airport, BookingSettings } from "@/modules/content/types";
import { BookingForm } from "./booking-form";

/** Compact trip summary with an "Update Search" dialog. mode=update persists via server action. */
export function JourneySummary({ journey, airports, booking, mode }: { journey: Journey; airports: Airport[]; booking: BookingSettings; mode: "start" | "update" }) {
  const [open, setOpen] = useState(false);
  const rows = describeJourney(journey);
  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="max-w-[16rem] truncate font-semibold" title={v}>{v}</dd>
          </div>
        ))}
      </dl>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="secondary" size="sm" className="shrink-0"><Pencil aria-hidden /> Update search</Button>
        </DialogTrigger>
        <DialogContent title="Update your search" description="Change trip type, locations or dates." side="bottom" className="dialog-anim sm:max-w-3xl md:p-7 lg:max-w-4xl">
          <BookingForm initial={journey} airports={airports} booking={booking} mode={mode} compact layout="stack" onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
