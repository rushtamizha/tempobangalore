"use client";

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { FormRow } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { loginAction } from "@/modules/auth/actions";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialError ? { error: initialError } : undefined);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormRow label="Email" htmlFor="email">
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input id="email" name="email" type="email" autoComplete="username" placeholder="you@example.com" required className="h-11 pl-10" />
        </div>
      </FormRow>
      <FormRow label="Password" htmlFor="password">
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="h-11 pr-11 pl-10" />
          {/* 6px inside the 44px field, so its corners nest: field 10px, button 4px. */}
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded text-muted transition-colors hover:bg-surface hover:text-ink">
            {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      </FormRow>
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" loading={pending} className="mt-2 h-11 w-full">Sign in <ArrowRight aria-hidden /></Button>
    </form>
  );
}
