"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Tag, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { previewFare, submitBooking } from "@/modules/bookings/actions";
import { bookingRequestSchema, type BookingRequestInput } from "@/modules/bookings/schemas";
import type { FareResult } from "@/modules/fares/engine";
import { FareBreakdown } from "./fare-breakdown";
import { useTransitionRouter } from "@/lib/use-transition-router";

export function ReviewForm({ modelSlug, defaultEmail, initialFare, cancellationTerms, maxPassengers }: {
  modelSlug: string; defaultEmail: string; initialFare: FareResult; cancellationTerms: string; maxPassengers: number;
}) {
  const [fare, setFare] = useState(initialFare);
  const [error, setError] = useState<string | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { pending, start, replace } = useTransitionRouter();
  const [applying, startApply] = useTransition();
  const startedAt = useRef(Date.now());
  // One key per review session: repeated clicks/retries hit the DB idempotency guard.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const { register, control, handleSubmit, getValues, setValue, setError: setFieldError, formState: { errors } } = useForm<BookingRequestInput>({
    resolver: zodResolver(bookingRequestSchema),
    defaultValues: { idempotencyKey, modelSlug, contactEmail: defaultEmail, couponCode: "", passengers: [], consent: undefined as unknown as true, website: "" },
  });
  const pax = useFieldArray({ control, name: "passengers" });

  const applyCoupon = () => {
    const code = (getValues("couponCode") ?? "").trim();
    if (!code) return;
    startApply(async () => {
      const r = await previewFare({ modelSlug, couponCode: code });
      if (r.ok && r.data) {
        setFare(r.data);
        setCouponMsg({ ok: true, text: "Coupon applied" });
      } else {
        setCouponMsg({ ok: false, text: r.ok ? "Coupon not applicable" : r.error });
      }
    });
  };

  const removeCoupon = () => {
    setValue("couponCode", "");
    setCouponMsg(null);
    setFare(initialFare);
  };

  const onSubmit = handleSubmit((v) => {
    if (pending) return;
    setError(null);
    start(async () => {
      const r = await submitBooking({ ...v, couponCode: couponMsg?.ok ? v.couponCode : "", startedAt: startedAt.current });
      if (r.ok) return replace(r.redirectTo!);
      setError(r.error);
      for (const [k, m] of Object.entries(r.fieldErrors ?? {})) setFieldError(k as "contactEmail", { message: m });
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <section className="card p-5 sm:p-6" aria-labelledby="pax-h">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="pax-h" className="text-lg font-bold">Co-passengers <span className="text-sm font-normal text-muted">(optional)</span></h2>
            <p className="text-sm text-muted">Helpful for permits and hotel check-ins.</p>
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={pax.fields.length >= maxPassengers - 1} onClick={() => pax.append({ fullName: "", age: undefined })}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
        {pax.fields.length > 0 && (
          <ul className="mt-4 space-y-3">
            {pax.fields.map((p, i) => (
              <li key={p.id} className="grid grid-cols-[1fr_90px_auto] items-end gap-2">
                <Field label={`Passenger ${i + 2} name`} error={errors.passengers?.[i]?.fullName?.message}>
                  {(a) => <Input {...a} {...register(`passengers.${i}.fullName`)} autoComplete="off" />}
                </Field>
                <Field label="Age" error={errors.passengers?.[i]?.age?.message}>
                  {(a) => <Input {...a} {...register(`passengers.${i}.age`)} inputMode="numeric" />}
                </Field>
                <Button type="button" variant="ghost" size="icon" className="mb-1" aria-label={`Remove passenger ${i + 2}`} onClick={() => pax.remove(i)}><Trash2 aria-hidden /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="contact-h">
        <h2 id="contact-h" className="text-lg font-bold">Contact & coupon</h2>
        <Field label="Booking confirmation email" error={errors.contactEmail?.message} required>
          {(a) => <Input {...a} {...register("contactEmail")} type="email" autoComplete="email" />}
        </Field>
        {fare.kind === "priced" && (
          <Field label="Coupon code (optional)" error={errors.couponCode?.message}>
            {(a) => (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-brand-500" aria-hidden />
                  <Input {...a} {...register("couponCode")} className="pl-10 uppercase" autoCapitalize="characters" readOnly={couponMsg?.ok} />
                </div>
                {couponMsg?.ok
                  ? <Button type="button" variant="outline" onClick={removeCoupon}>Remove</Button>
                  : <Button type="button" variant="secondary" loading={applying} onClick={applyCoupon}>Apply</Button>}
              </div>
            )}
          </Field>
        )}
        {couponMsg && <p role="status" className={`text-sm ${couponMsg.ok ? "text-emerald-700" : "text-red-600"}`}>{couponMsg.text}</p>}
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="fare-h">
        <h2 id="fare-h" className="mb-4 text-lg font-bold">Fare breakdown</h2>
        <FareBreakdown fare={fare} />
        <p className="mt-4 text-xs text-muted">Fares are calculated by our system from the current published tariff. The amount shown is saved with your request and is not charged online.</p>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="terms-h">
        <h2 id="terms-h" className="mb-2 text-lg font-bold">Cancellation terms</h2>
        <p className="text-sm text-muted">{cancellationTerms}</p>
        <Controller
          control={control}
          name="consent"
          render={({ field }) => (
            <Checkbox
              className="mt-4"
              checked={field.value === true}
              onCheckedChange={(v) => field.onChange(v)}
              aria-invalid={Boolean(errors.consent)}
              label={<span className="font-normal">I confirm the trip details are correct and agree to the <a href="/terms" className="font-semibold text-brand-600 underline" target="_blank">terms & cancellation policy</a>. I understand this is a booking request and will be confirmed by the team.</span>}
            />
          )}
        />
        {errors.consent && <p role="alert" className="mt-2 text-xs font-medium text-red-600">{errors.consent.message}</p>}
      </section>

      <input type="text" {...register("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {error && <Alert tone="error">{error}</Alert>}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-gradient-to-t from-white via-white to-white/0 px-4 pt-4 pb-2 md:static md:m-0 md:bg-none md:p-0">
        <Button type="submit" size="lg" loading={pending} className="w-full sm:w-auto">Submit Booking Request</Button>
      </div>
    </form>
  );
}
