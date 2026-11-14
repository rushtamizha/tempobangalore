"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subscribeNewsletter } from "@/modules/bookings/actions";

export function Newsletter({ heading, subheading }: { heading: string | null; subheading: string | null }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const startedAt = useRef(Date.now());
  return (
    <section className="container-x py-12">
      <div className="card flex flex-col gap-6 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold sm:text-3xl">{heading}</h2>
          {subheading && <p className="mt-2 text-muted">{subheading}</p>}
        </div>
        <form
          className="flex w-full max-w-md flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await subscribeNewsletter({ email: fd.get("email"), website: fd.get("website") ?? "", startedAt: startedAt.current });
              setMsg(r.ok ? { ok: true, text: "Thanks! You're subscribed." } : { ok: false, text: r.error });
            });
          }}
        >
          <label htmlFor="nl-email" className="sr-only">Email address</label>
          <Input id="nl-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="flex-1" />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <Button type="submit" loading={pending} className="h-12">Subscribe</Button>
          {msg && <p role="status" className={`text-sm sm:sr-only ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
        </form>
      </div>
      {msg && <p role="status" aria-hidden className={`mt-2 hidden text-center text-sm sm:block ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}
