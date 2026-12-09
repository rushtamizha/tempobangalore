"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changeOwnPassword } from "@/modules/admin/staff-actions";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";

export function AccountForm() {
  const [v, setV] = useState({ current: "", next: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      noValidate
      className="space-y-4 sm:space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await changeOwnPassword(v);
          if (!r.ok) { setErrors(r.fieldErrors ?? {}); setMsg({ ok: false, text: r.error }); return; }
          setV({ current: "", next: "" }); setErrors({}); setMsg({ ok: true, text: "Password changed" });
        });
      }}
    >
      <Panel title="Change password" description="The password you use to sign in to this admin." bodyClassName="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormRow label="Current password" htmlFor="acc-current" error={errors.current}>
          <Input id="acc-current" type="password" autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
        </FormRow>
        <FormRow label="New password" htmlFor="acc-next" error={errors.next} help="At least 10 characters.">
          <Input id="acc-next" type="password" autoComplete="new-password" value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} />
        </FormRow>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={pending} className="max-sm:flex-1">Change password</Button>
        <SaveStatus dirty={Boolean(v.current || v.next)} msg={msg} />
      </ActionBar>
    </form>
  );
}
