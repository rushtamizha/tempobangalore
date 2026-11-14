"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, m } from "framer-motion";
import { ArrowLeft, ArrowRight, Bus, Car, Check, Crown, Pencil, Users } from "lucide-react";
import { Fragment, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { submitEnquiry } from "@/modules/bookings/actions";
import { describeJourney } from "@/modules/bookings/describe";
import { enquirySchema, type EnquiryInput, type Journey } from "@/modules/bookings/schemas";
import type { Airport, BookingSettings, Category, VehicleModel } from "@/modules/content/types";
import { BookingForm } from "./booking-form";
import { useTransitionRouter } from "@/lib/use-transition-router";

const STEPS = ["Trip", "Vehicle", "Contact"] as const;
const ICON: Record<string, typeof Bus> = { "tempo-traveller": Bus, urbania: Crown, cabs: Car };

/**
 * In-place booking start for the hero: trip → vehicle class → contact, one compact step at a time with a progress
 * bar, so the hero keeps roughly the same height. On submit it saves the enquiry and continues to vehicle results.
 */
export function HeroBooking({ airports, booking, categories, models }: {
  airports: Airport[]; booking: BookingSettings; categories: Category[]; models: VehicleModel[];
}) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [journey, setJourney] = useState<Journey | null>(null);
  const { pending, start, push } = useTransitionRouter();
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const { register, handleSubmit, watch, setValue, trigger, setError: setFieldError, formState: { errors, touchedFields, isSubmitted } } = useForm<EnquiryInput>({
    resolver: zodResolver(enquirySchema),
    mode: "onTouched",
    defaultValues: { idempotencyKey, categorySlug: categories[0]?.slug, website: "" },
  });
  const cat = watch("categorySlug");
  const capacityOptions = useMemo(() => {
    const c = categories.find((x) => x.slug === cat);
    return [...new Set(models.filter((x) => !c || x.category_id === c.id).map((x) => x.seats))].sort((a, b) => a - b);
  }, [cat, categories, models]);
  const ok = (k: keyof EnquiryInput) => Boolean((touchedFields[k] || isSubmitted) && !errors[k] && watch(k));

  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); };

  const onSubmit = handleSubmit((values) => {
    setError(null);
    start(async () => {
      const res = await submitEnquiry({ ...values, startedAt: startedAt.current });
      if (res.ok) return push(res.redirectTo ?? "/book/results");
      setError(res.error);
      for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof EnquiryInput, { message: msg });
    });
  });

  const summary = journey ? describeJourney(journey).filter(([k]) => k !== "Trip").map(([, v]) => v) : [];

  return (
    <div className="booking-card overflow-hidden rounded-[var(--radius-card)] border border-line bg-white text-ink shadow-[0_1px_3px_rgb(15_23_42/0.06)]">
      {/* Progress header — same horizontal padding as the step body so everything lines up */}
      <AnimatePresence initial={false}>
      {step > 0 && (
      <m.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="overflow-hidden"
      >
      <div className="flex h-14 items-center gap-4 border-b border-line px-4 sm:px-6">
        <ol className="flex min-w-0 flex-1 items-center" aria-label="Booking progress">
          {STEPS.map((label, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <Fragment key={label}>
                <li className="shrink-0" aria-current={active ? "step" : undefined}>
                  <button
                    type="button"
                    disabled={i > step || pending}
                    onClick={() => go(i)}
                    className={cn(
                      "flex items-center gap-2 rounded-full py-1 pr-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-default",
                      active ? "text-ink" : done ? "text-emerald-700 hover:text-emerald-800" : "text-muted",
                    )}
                  >
                    <span className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-all duration-300",
                      active ? "bg-brand-500 text-white ring-4 ring-brand-100" : done ? "bg-emerald-500 text-white" : "bg-white text-muted ring-1 ring-line",
                    )}>
                      {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
                    </span>
                    <span className={cn(!active && "hidden sm:inline")}>{label}</span>
                  </button>
                </li>
                {i < STEPS.length - 1 && (
                  <li aria-hidden className="relative mx-2 h-0.5 min-w-4 flex-1 overflow-hidden rounded-full bg-line sm:mx-3">
                    <m.span className="absolute inset-y-0 left-0 rounded-full bg-emerald-500" initial={false} animate={{ width: done ? "100%" : "0%" }} transition={{ duration: 0.35, ease: "easeOut" }} />
                  </li>
                )}
              </Fragment>
            );
          })}
        </ol>
        <span className="shrink-0 text-xs font-medium text-muted tabular-nums">Step {step + 1} of {STEPS.length}</span>
      </div>
      </m.div>
      )}
      </AnimatePresence>

      {journey && step > 0 && (
        <button type="button" onClick={() => go(0)} className="group flex h-10 w-full items-center gap-3 border-b border-line bg-surface/60 px-4 text-left text-xs text-muted transition-colors hover:bg-brand-50 sm:px-6">
          <span className="min-w-0 truncate">{summary.join("  ·  ")}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 font-semibold text-brand-600 opacity-80 group-hover:opacity-100"><Pencil className="size-3.5" aria-hidden /> Edit trip</span>
        </button>
      )}

      <div className="relative">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <m.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -28 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {step === 0 && (
              <div className="p-4 sm:p-6">
                <BookingForm
                  compact
                  initial={journey ?? undefined}
                  airports={airports}
                  booking={booking}
                  onJourney={(j) => { setJourney(j); setValue("journey", j); go(1); }}
                />
              </div>
            )}

            {step === 1 && (
              <div className="p-4 sm:p-6">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                  <fieldset className="min-w-0 flex-1">
                    <legend className="mb-1.5 text-[13px] font-semibold text-ink/80">Vehicle class</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {categories.map((c) => {
                        const Icon = ICON[c.slug] ?? Bus;
                        const active = cat === c.slug;
                        return (
                          <label key={c.id} className={cn("flex h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 transition-all", active ? "border-brand-500 bg-brand-50/60 ring-4 ring-brand-100" : "border-line hover:border-brand-300")}>
                            <input type="radio" value={c.slug} {...register("categorySlug")} onChange={() => { setValue("categorySlug", c.slug); setValue("capacity", undefined); }} className="sr-only" />
                            <span className={cn("grid size-8 place-items-center rounded-lg transition-colors", active ? "bg-brand-500 text-white" : "bg-surface text-brand-600")}><Icon className="size-4" aria-hidden /></span>
                            <span className="min-w-0 truncate text-sm font-semibold">{c.name}</span>
                            {c.seat_range && <span className="ml-auto hidden text-xs whitespace-nowrap text-muted xl:inline">{c.seat_range}</span>}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  <Field label="Passengers" error={errors.capacity?.message} className="lg:w-56">
                    {(a) => (
                      <Select {...a} value={watch("capacity") ? String(watch("capacity")) : ""} onValueChange={(val) => setValue("capacity", val ? Number(val) : undefined, { shouldValidate: true })}
                        icon={<Users className="text-violet-500" />}
                        options={[{ value: "", label: "Any size" }, ...capacityOptions.map((n) => ({ value: String(n), label: `Up to ${n} passengers` }))]} />
                    )}
                  </Field>
                  <Button type="button" size="lg" variant="outline" className="h-12" onClick={() => go(0)}>
                    <ArrowLeft aria-hidden /> Back
                  </Button>
                  <Button type="button" size="lg" className="h-12" onClick={async () => { if (await trigger(["categorySlug", "capacity"])) go(2); }}>
                    Continue <ArrowRight aria-hidden />
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <form onSubmit={onSubmit} noValidate className="p-4 sm:p-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.3fr] lg:items-start">
                  <Field label="Full name" error={errors.fullName?.message} valid={ok("fullName")} required>
                    {(a) => <Input {...a} {...register("fullName")} autoComplete="name" placeholder="As per ID" autoFocus />}
                  </Field>
                  <Field label="Mobile" error={errors.phone?.message} valid={ok("phone")} required>
                    {(a) => (
                      <div className="flex">
                        <span className="grid h-12 place-items-center rounded-l-xl border border-r-0 border-line bg-surface px-2.5 text-sm font-semibold text-muted">+91</span>
                        <Input {...a} {...register("phone")} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} placeholder="98765 43210" className="rounded-l-none" />
                      </div>
                    )}
                  </Field>
                  <Field label="Email" error={errors.email?.message} valid={ok("email")} required>
                    {(a) => <Input {...a} {...register("email")} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" />}
                  </Field>
                  <Field label="Pickup address" error={errors.pickupAddress?.message} valid={ok("pickupAddress")} required>
                    {(a) => <Input {...a} {...register("pickupAddress")} autoComplete="street-address" placeholder="House, street, area" />}
                  </Field>
                </div>
                <input type="text" {...register("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                {error && <Alert tone="error" className="mt-4">{error}</Alert>}
                <div className="mt-4 flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
                  <p className="text-xs text-muted sm:mr-auto">No payment needed. We use your details only to manage this booking.</p>
                  <div className="flex gap-3">
                    <Button type="button" size="lg" variant="outline" className="h-12" onClick={() => go(1)} disabled={pending}><ArrowLeft aria-hidden /> Back</Button>
                    <Button type="submit" size="lg" loading={pending} className="h-12 flex-1 sm:flex-none">See vehicles <ArrowRight aria-hidden /></Button>
                  </div>
                </div>
              </form>
            )}
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
