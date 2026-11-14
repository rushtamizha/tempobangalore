"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Bus, Car, Crown, Users } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { submitEnquiry } from "@/modules/bookings/actions";
import { enquirySchema, type EnquiryInput, type Journey } from "@/modules/bookings/schemas";
import type { Category, VehicleModel } from "@/modules/content/types";
import { useTransitionRouter } from "@/lib/use-transition-router";

const ICON: Record<string, typeof Bus> = { "tempo-traveller": Bus, urbania: Crown, cabs: Car };

export function DetailsForm({ journey, categories, models }: { journey: Journey; categories: Category[]; models: VehicleModel[] }) {
  const { pending, start, push } = useTransitionRouter();
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const { register, handleSubmit, watch, setValue, setError: setFieldError, formState: { errors, touchedFields, isSubmitted } } = useForm<EnquiryInput>({
    resolver: zodResolver(enquirySchema),
    mode: "onTouched",
    defaultValues: { idempotencyKey, journey, categorySlug: categories[0]?.slug, website: "" },
  });
  const cat = watch("categorySlug");
  const capacityOptions = useMemo(() => {
    const c = categories.find((x) => x.slug === cat);
    const seats = models.filter((m) => !c || m.category_id === c.id).map((m) => m.seats);
    return [...new Set(seats)].sort((a, b) => a - b);
  }, [cat, categories, models]);
  const ok = (k: keyof EnquiryInput) => Boolean((touchedFields[k] || isSubmitted) && !errors[k] && watch(k));

  const onSubmit = handleSubmit((values) => {
    setError(null);
    start(async () => {
      const res = await submitEnquiry({ ...values, startedAt: startedAt.current });
      if (res.ok) return push(res.redirectTo ?? "/book/results");
      setError(res.error);
      for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) setFieldError(k as keyof EnquiryInput, { message: msg });
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <section className="card p-5 sm:p-6" aria-labelledby="class-h">
        <h2 id="class-h" className="text-xl font-bold">Book your trip</h2>
        <p className="mt-1 text-sm text-muted">Choose a vehicle class and how many people are travelling.</p>
        <fieldset className="mt-5">
          <legend className="mb-2 text-[13px] font-semibold text-ink/80">Vehicle class</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((c) => {
              const Icon = ICON[c.slug] ?? Bus;
              const active = cat === c.slug;
              return (
                <label key={c.id} className={cn("flex cursor-pointer items-center gap-4 rounded-2xl border p-4 transition-all", active ? "border-brand-500 bg-brand-50/60 ring-4 ring-brand-100" : "border-line hover:border-brand-300")}>
                  <input type="radio" value={c.slug} {...register("categorySlug")} onChange={() => { setValue("categorySlug", c.slug); setValue("capacity", undefined); }} className="sr-only" />
                  <span className={cn("grid size-11 place-items-center rounded-xl", active ? "bg-brand-500 text-white" : "bg-surface text-brand-600")}><Icon className="size-5" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{c.name}</span>
                    {c.seat_range && <span className="text-xs text-muted">{c.seat_range}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Passengers / seating capacity" error={errors.capacity?.message} className="mt-5 sm:max-w-xs">
          {(a) => (
            <Select {...a} value={watch("capacity") ? String(watch("capacity")) : ""} onValueChange={(val) => setValue("capacity", val ? Number(val) : undefined, { shouldValidate: true })}
                        icon={<Users className="text-brand-500" />}
                        options={[{ value: "", label: "Any size" }, ...capacityOptions.map((n) => ({ value: String(n), label: `Up to ${n} passengers` }))]} />
          )}
        </Field>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="guest-h">
        <h2 id="guest-h" className="text-xl font-bold">Contact details</h2>
        <p className="mt-1 text-sm text-muted">We use these only to manage your booking.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={errors.fullName?.message} valid={ok("fullName")} required>
            {(a) => <Input {...a} {...register("fullName")} autoComplete="name" placeholder="As per ID" />}
          </Field>
          <Field label="Mobile number" error={errors.phone?.message} valid={ok("phone")} required hint="10-digit Indian mobile">
            {(a) => (
              <div className="flex">
                <span className="grid h-12 place-items-center rounded-l-xl border border-r-0 border-line bg-surface px-3 text-sm font-semibold text-muted">+91</span>
                <Input {...a} {...register("phone")} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} placeholder="98765 43210" className="rounded-l-none" />
              </div>
            )}
          </Field>
          <Field label="Email" error={errors.email?.message} valid={ok("email")} required>
            {(a) => <Input {...a} {...register("email")} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" />}
          </Field>
          <Field label="Pickup address" error={errors.pickupAddress?.message} valid={ok("pickupAddress")} required>
            {(a) => <Input {...a} {...register("pickupAddress")} autoComplete="street-address" placeholder="House / building, street, area" />}
          </Field>
          <Field label="Notes (optional)" error={errors.notes?.message} className="sm:col-span-2">
            {(a) => <Textarea {...a} {...register("notes")} placeholder="Luggage, stops, special requests…" maxLength={1000} />}
          </Field>
        </div>
        <input type="text" {...register("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      </section>

      {error && <Alert tone="error">{error}</Alert>}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-gradient-to-t from-white via-white to-white/0 px-4 pt-4 pb-2 md:static md:m-0 md:bg-none md:p-0">
        <Button type="submit" size="lg" loading={pending} className="w-full sm:w-auto">See available vehicles</Button>
      </div>
    </form>
  );
}
