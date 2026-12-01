"use client";

import { Button } from "@/components/ui/button";
import { resendEmailAction } from "@/modules/admin/actions";
import { useTransitionRouter } from "@/lib/use-transition-router";

/** Status changes, notes and assignment live in src/components/admin/crm (booking screen). */
export function ResendButton({ emailId }: { emailId: string }) {
  const { pending, start, refresh } = useTransitionRouter();
  return <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => { await resendEmailAction(emailId); refresh(); })}>Resend</Button>;
}
