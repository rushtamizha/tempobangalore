"use client";

import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { loginAction } from "@/modules/auth/actions";

const darkButton = "h-12 w-full rounded-xl bg-gradient-to-b from-[#2b2f3a] to-[#0b0d12] text-[15px] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_8px_20px_-8px_rgb(0_0_0/0.5)] ring-1 ring-black hover:from-[#353a47] hover:to-[#14171f]";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialError ? { error: initialError } : undefined);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium text-ink/80">Email address</label>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-brand-500" aria-hidden />
          <Input id="email" name="email" type="email" autoComplete="username" placeholder="you@example.com" required className="pl-11" />
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium text-ink/80">Password</label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-brand-500" aria-hidden />
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" placeholder="••••••••••••" required className="px-11" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
            className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" loading={pending} className={darkButton}>Sign in <ArrowRight aria-hidden /></Button>
    </form>
  );
}
