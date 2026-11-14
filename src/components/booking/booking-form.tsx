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

export function BookingForm({
  initial, airports, booking, mode = "start", onDone, compact, onJourney, layout = "row",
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
}) {
  const { pending, start, push, refresh } = useTransitionRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [locateError, setLocateError] = useState<Partial<Record<"pickup" | "destination" | "location", string>>>({});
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
      push(`/book?j=${encodeJourney(journey)}`);
      return;
    }
    start(async () => {
      const res = await updateSearch(journey);
      if (!res.ok) return setServerError(res.error);
      refresh();
      onDone?.();
    });
  });

  const place = (name: "pickup" | "destination" | "location", label: string, placeholder: string, allowCurrent = false, tone: "pickup" | "drop" = "pickup") => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field label={label} error={locateError[name] ?? errors[name]?.message} valid={ok(name)} required className={lay("min-w-0 flex-1", "min-w-0 sm:order-3")}>
          {(a) => (
            <LocationInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder={placeholder} allowCurrent={allowCurrent} tone={tone} inputProps={a}
              onLocateError={(msg) => setLocateError((m) => ({ ...m, [name]: msg ?? undefined }))} />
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
    <form onSubmit={onSubmit} noValidate className={cn("booking-card rounded-[var(--radius-card)] border border-line bg-white p-3 shadow-[0_1px_3px_rgb(15_23_42/0.06)] sm:p-5", compact && "shadow-none border-0 p-0 sm:p-0")} aria-label="Search vehicles">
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
          <m.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} role="radiogroup" aria-label="Outstation trip" className="mb-4 inline-flex gap-1 rounded-full border border-line p-1">
            {(["round_trip", "one_way"] as const).map((t) => {
              const Icon = t === "round_trip" ? Repeat : MoveRight;
              const color = t === "round_trip" ? "text-emerald-600" : "text-violet-500";
              const active = v.tripType === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setValue("tripType", t)}
                  className={cn("relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors", active ? "text-brand-700" : "text-muted hover:text-ink")}
                >
                  {active && <m.span layoutId="outstation-pill" className="absolute inset-0 -z-0 rounded-full bg-brand-50 ring-1 ring-brand-200" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                  <Icon className={cn("relative size-4", color)} aria-hidden /> <span className="relative">{TRIP_LABELS[t]}</span>
                </button>
              );
            })}
          </m.div>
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
              {place("pickup", "Pickup", "Search area", true)}
              {place("destination", "Destination", "Where to?", false, "drop")}
              {when("pickupAt", "Pickup date & time", v.tripType === "one_way")}
              {v.tripType === "round_trip" && when("returnAt", "Return date & time")}
            </>
          )}

          {v.tripType === "local" && (
            <>
              {place("pickup", "Pickup", "Search area", true)}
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
              <fieldset className={lay("flex flex-col gap-1.5 lg:w-48", "flex min-w-0 flex-col gap-1.5 sm:order-1")}>
                <legend className="mb-1.5 text-[13px] font-semibold text-ink/80">Transfer</legend>
                <div className="grid h-12 grid-cols-2 gap-1 rounded-xl bg-surface p-1">
                  {(["pickup", "drop"] as const).map((d) => (
                    <label key={d} className={cn("flex cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold", v.direction === d ? "bg-white text-brand-600 shadow-sm" : "text-muted")}>
                      <input type="radio" className="sr-only" name="direction" value={d} checked={v.direction === d} onChange={() => setValue("direction", d)} />
                      {d === "pickup" ? <PlaneLanding className="size-4 text-sky-500" aria-hidden /> : <PlaneTakeoff className="size-4 text-sky-500" aria-hidden />}
                      {d === "pickup" ? "Pickup" : "Drop"}
                    </label>
                  ))}
                </div>
              </fieldset>
              {v.direction === "drop" && place("location", "Pickup location", "Search address", true)}
              <div className={cn("flex gap-3", lay("lg:w-80", "min-w-0 sm:order-2"))}>
                <Controller
                  control={control}
                  name="airportCode"
                  render={({ field }) => (
                    <Field label={v.direction === "pickup" ? "From airport" : "To airport"} error={errors.airportCode?.message} required className="flex-1">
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
                    <Field label="Terminal" error={errors.terminal?.message} valid={ok("terminal")} required className="flex-1">
                      {(a) => (
                        <Select {...a} value={field.value ?? ""} onValueChange={field.onChange} onBlur={field.onBlur} placeholder="Select"
                          options={(airport?.terminals ?? []).map((t) => ({ value: t, label: t }))} />
                      )}
                    </Field>
                  )}
                />
              </div>
              {v.direction === "pickup" && place("location", "Drop location", "Drop address", false, "drop")}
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
