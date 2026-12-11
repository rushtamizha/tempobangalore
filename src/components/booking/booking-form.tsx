"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Plane, PlaneLanding, PlaneTakeoff, Repeat, Clock, MoveRight, Route } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { updateSearch } from "@/modules/bookings/actions";
import { encodeJourney } from "@/modules/bookings/codec";
import { BOOKING_RULES, journeySchema, TRIP_LABELS, type Journey, type Place, type TripType } from "@/modules/bookings/schemas";
import type { Airport, BookingSettings } from "@/modules/content/types";
import { addDaysLocal, DateTimeInput, minPickupLocal } from "./datetime-input";
import { LocationInput } from "./location-input";
import { useTransitionRouter } from "@/lib/use-transition-router";

interface FormValues {
  tripType: TripType;
  pickup?: Place;
  destination?: Place;
  pickupAt?: string;
  returnAt?: string;
  packageKey?: string;
  direction?: "pickup" | "drop";
  airportCode?: string;
  terminal?: string;
  location?: Place;
}

type TabKey = "outstation" | "local" | "airport";
const TABS: { key: TabKey; label: string; icon: typeof Plane; color: string }[] = [
  { key: "outstation", label: "Outstation", icon: Route, color: "text-emerald-600" },
  { key: "local", label: "Local Trip", icon: Clock, color: "text-amber-500" },
  { key: "airport", label: "Airport Trip", icon: Plane, color: "text-sky-500" },
];
const tabOf = (t: TripType): TabKey => (t === "round_trip" || t === "one_way" ? "outstation" : t);

function toJourney(v: FormValues): unknown {
  switch (v.tripType) {
    case "round_trip": return { tripType: v.tripType, pickup: v.pickup, destination: v.destination, pickupAt: v.pickupAt, returnAt: v.returnAt };
    case "one_way": return { tripType: v.tripType, pickup: v.pickup, destination: v.destination, pickupAt: v.pickupAt };
    case "local": return { tripType: v.tripType, pickup: v.pickup, packageKey: v.packageKey, pickupAt: v.pickupAt };
    case "airport": return { tripType: v.tripType, direction: v.direction, airportCode: v.airportCode, terminal: v.terminal, location: v.location, pickupAt: v.pickupAt };
  }
}

const resolver: Resolver<FormValues> = async (values) => {
  const r = journeySchema.safeParse(toJourney(values));
  if (r.success) return { values, errors: {} };
  const errors: Record<string, { type: string; message: string }> = {};
  for (const i of r.error.issues) {
    const key = String(i.path[0] ?? "root");
    errors[key] ??= { type: i.code, message: i.message };
  }
  return { values: {}, errors: errors as never };
};

/** Pill switch above the fields for a tab's two kinds of trip: round trip or one way, airport pickup or drop. */
function ModeToggle<T extends string>({ label, layoutId, value, onChange, options }: {
  label: string; layoutId: string; value: T; onChange: (v: T) => void;
  /** `short` replaces the label on phones so the switch never runs past the card. */
  options: { value: T; label: string; short?: string; icon: typeof Plane; color: string }[];
}) {
  return (
    <m.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} role="radiogroup" aria-label={label} className="mb-4 inline-flex gap-1 rounded-full border border-line p-1">
      {options.map(({ value: key, label: text, short, icon: Icon, color }) => {
        const active = value === key;
        return (
          <button key={key} type="button" role="radio" aria-checked={active} onClick={() => onChange(key)}
            className={cn("relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors", active ? "text-brand-700" : "text-muted hover:text-ink")}>
            {active && <m.span layoutId={layoutId} className="absolute inset-0 -z-0 rounded-full bg-brand-50 ring-1 ring-brand-200" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <Icon className={cn("relative size-4", color)} aria-hidden />
            {short ? <><span className="relative sm:hidden">{short}</span><span className="relative max-sm:hidden">{text}</span></> : <span className="relative">{text}</span>}
          </button>
        );
      })}
    </m.div>
  );
}

export function BookingForm({
  initial, airports, booking, mode = "start", onDone, compact, onJourney, layout = "row", vehicleClass,
}: {
  initial?: Partial<Journey> & { tripType?: TripType };
  airports: Airport[];
  booking: BookingSettings;
  mode?: "start" | "update";
  onDone?: () => void;
  /** When set (start mode), hand the validated journey to the parent instead of navigating to /book. */
  onJourney?: (journey: Journey) => void;
  compact?: boolean;
  /** "row": one line on desktop (hero/pages). "stack": even two-column grid for narrow containers such as modals. */
  layout?: "row" | "stack";
  /** Category slug to have chosen on the next step: a vehicle type's own page passes its own. */
  vehicleClass?: string;
}) {
  const { pending, start, push, refresh } = useTransitionRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const firstAirport = airports[0];
  const init = initial as FormValues | undefined;
  const stack = layout === "stack";
  /** Pick the class for the current layout. */
  const lay = (row: string, stacked: string) => (stack ? stacked : row);

  const { control, handleSubmit, watch, setValue, formState: { errors, touchedFields, isSubmitted } } = useForm<FormValues>({
    resolver,
    mode: "onTouched",
    defaultValues: {
      direction: "pickup",
      airportCode: firstAirport?.code,
      terminal: undefined,
      packageKey: booking.localPackages[1] ? `${booking.localPackages[1].hours}-${booking.localPackages[1].km}` : undefined,
      ...init,
      tripType: init?.tripType ?? "round_trip",
    },
  });

  const v = watch();
  const minPickup = minPickupLocal(BOOKING_RULES.minLeadHours);
  const maxPickup = addDaysLocal(minPickup, BOOKING_RULES.maxAdvanceDays);
  const airport = airports.find((a) => a.code === v.airportCode);
  const ok = (name: keyof FormValues) => (touchedFields[name] || isSubmitted) && !errors[name] && Boolean(v[name]);

  const onSubmit = handleSubmit((values) => {
    const journey = journeySchema.parse(toJourney(values));
    setServerError(null);
    try { sessionStorage.setItem("tib:journey", JSON.stringify(journey)); } catch { /* private mode */ }
    if (mode === "start" && onJourney) return onJourney(journey);
    if (mode === "start") {
      push(`/book?j=${encodeJourney(journey)}${vehicleClass ? `&class=${encodeURIComponent(vehicleClass)}` : ""}`);
      return;
    }
    start(async () => {
      const res = await updateSearch(journey);
      if (!res.ok) return setServerError(res.error);
      refresh();
      onDone?.();
    });
  });

  const place = (name: "pickup" | "destination" | "location", label: string, placeholder: string, tone: "pickup" | "drop" = "pickup") => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field label={label} error={errors[name]?.message} valid={ok(name)} required className={lay("min-w-0 flex-1", "min-w-0 sm:order-3")}>
          {(a) => (
            <LocationInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder={placeholder} tone={tone} inputProps={a} />
          )}
        </Field>
      )}
    />
  );

  const when = (name: "pickupAt" | "returnAt", label: string, fullWidth = false) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field label={label} error={errors[name]?.message} valid={ok(name)} required className={lay("min-w-0 lg:max-w-60 lg:flex-1", cn("min-w-0 sm:order-4", fullWidth && "sm:col-span-2"))}>
          {(a) => (
            <DateTimeInput
              value={field.value}
              onChange={(val) => {
                field.onChange(val);
                if (name === "pickupAt" && v.returnAt && val && v.returnAt <= val) setValue("returnAt", undefined);
              }}
              onBlur={field.onBlur}
              min={name === "returnAt" && v.pickupAt ? v.pickupAt : minPickup}
              max={name === "returnAt" && v.pickupAt ? addDaysLocal(v.pickupAt, BOOKING_RULES.maxTripDays) : maxPickup}
              inputProps={a}
              title={label}
              timeLabel={name === "returnAt" ? "Return time" : "Pickup time"}
            />
          )}
        </Field>
      )}
    />
  );

  return (
    <form onSubmit={onSubmit} noValidate className={cn("booking-card rounded-[var(--radius-card)] border border-line bg-white p-3 sm:p-5", compact && "shadow-none border-0 p-0 sm:p-0")} aria-label="Search vehicles">
      <Tabs.Root value={tabOf(v.tripType)} onValueChange={(t) => setValue("tripType", t === "outstation" ? "round_trip" : (t as TripType))}>
        <Tabs.List aria-label="Trip type" className="mb-4 grid grid-cols-3 border-b border-line">
          {TABS.map(({ key, label, icon: Icon, color }) => (
            <Tabs.Trigger
              key={key}
              value={key}
              className="relative -mb-px flex flex-col items-center gap-1 px-1 pt-1 pb-3 text-[12px] font-semibold text-muted transition-colors hover:text-ink data-[state=active]:border-brand-500 data-[state=active]:text-brand-600 sm:flex-row sm:justify-center sm:gap-2 sm:text-sm"
            >
              <Icon className={cn("size-4 transition-transform duration-300", color, tabOf(v.tripType) === key && "scale-110")} aria-hidden /> {label}
              {tabOf(v.tripType) === key && (
                <m.span layoutId="trip-tab-underline" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-500" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {tabOf(v.tripType) === "outstation" && (
          <ModeToggle label="Outstation trip" layoutId="outstation-pill" value={v.tripType as "round_trip" | "one_way"} onChange={(t) => setValue("tripType", t)}
            options={[
              { value: "round_trip", label: TRIP_LABELS.round_trip, icon: Repeat, color: "text-emerald-600" },
              { value: "one_way", label: TRIP_LABELS.one_way, icon: MoveRight, color: "text-violet-500" },
            ]} />
        )}
        {v.tripType === "airport" && (
          <ModeToggle label="Airport transfer" layoutId="airport-pill" value={v.direction ?? "pickup"} onChange={(d) => setValue("direction", d)}
            options={[
              { value: "pickup", label: "Airport pickup", short: "Pickup", icon: PlaneLanding, color: "text-sky-500" },
              { value: "drop", label: "Airport drop", short: "Drop", icon: PlaneTakeoff, color: "text-sky-500" },
            ]} />
        )}

        <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={v.tripType === "airport" ? `airport-${v.direction}` : v.tripType}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className={lay("flex flex-col gap-3 lg:flex-row lg:items-start", "grid gap-3 sm:grid-cols-2 sm:items-start sm:gap-4")}
        >
          {(v.tripType === "round_trip" || v.tripType === "one_way") && (
            <>
              {place("pickup", "Pickup", "Search address or area")}
              {place("destination", "Destination", "Where to?", "drop")}
              {when("pickupAt", "Pickup date & time", v.tripType === "one_way")}
              {v.tripType === "round_trip" && when("returnAt", "Return date & time")}
            </>
          )}

          {v.tripType === "local" && (
            <>
              {place("pickup", "Pickup", "Search address or area")}
              <Controller
                control={control}
                name="packageKey"
                render={({ field }) => (
                  <Field label="Package" error={errors.packageKey?.message} required className={lay("lg:w-56", "min-w-0 sm:order-3")}>
                    {(a) => (
                      <Select {...a} value={field.value ?? ""} onValueChange={field.onChange} onBlur={field.onBlur} placeholder="Select package"
                        icon={<Clock className="text-amber-500" />}
                        options={booking.localPackages.map((p) => ({ value: `${p.hours}-${p.km}`, label: p.label }))} />
                    )}
                  </Field>
                )}
              />
              {when("pickupAt", "Pickup date & time", true)}
            </>
          )}

          {v.tripType === "airport" && (
            <>
              {v.direction === "drop" && place("location", "Pickup location", "Search address or area")}
              {/* Airport and terminal stack on phones and share a line on tablets. On wide screens they join the row sized to
                  their text; in the two-column pop-up each takes a column, so both rows line up. */}
              <div className={lay("flex flex-col gap-3 sm:flex-row lg:contents", "flex flex-col gap-3 sm:contents")}>
                <Controller
                  control={control}
                  name="airportCode"
                  render={({ field }) => (
                    <Field label={v.direction === "pickup" ? "From airport" : "To airport"} error={errors.airportCode?.message} required className={lay("min-w-0 sm:flex-[3_1_0%] lg:w-52 lg:flex-none", "min-w-0 sm:order-2")}>
                      {(a) => (
                        <Select {...a} value={field.value ?? ""} onValueChange={(val) => { field.onChange(val); setValue("terminal", undefined); }}
                          icon={<Plane className="text-sky-500" />}
                          options={airports.map((ap) => ({ value: ap.code, label: `${ap.code} · Bengaluru`, hint: ap.name }))} />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  control={control}
                  name="terminal"
                  render={({ field }) => (
                    <Field label="Terminal" error={errors.terminal?.message} valid={ok("terminal")} required className={lay("min-w-0 sm:flex-[2_1_0%] lg:w-36 lg:flex-none", "min-w-0 sm:order-2")}>
                      {(a) => (
                        <Select {...a} value={field.value ?? ""} onValueChange={field.onChange} onBlur={field.onBlur} placeholder="Select"
                          options={(airport?.terminals ?? []).map((t) => ({ value: t, label: t }))} />
                      )}
                    </Field>
                  )}
                />
              </div>
              {v.direction === "pickup" && place("location", "Drop location", "Search address or area", "drop")}
              {when("pickupAt", v.direction === "pickup" ? "Flight arrival" : "Pickup date & time")}
            </>
          )}

          <Button type="submit" size="lg" loading={pending} className={lay("mt-1 h-12 lg:mt-[26px] lg:w-auto", "mt-1 h-12 w-full sm:order-5 sm:col-span-2")}>
            {onJourney ? "Continue" : mode === "start" ? "Search vehicles" : "Update search"} <ArrowRight aria-hidden />
          </Button>
        </m.div>
        </AnimatePresence>
      </Tabs.Root>
      {serverError && <Alert tone="error" className="mt-3">{serverError}</Alert>}
    </form>
  );
}
