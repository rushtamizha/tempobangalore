"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { saveStaff, type StaffInput } from "@/modules/admin/staff-actions";
import { ROLE_HELP, ROLE_LABEL, ROLES } from "@/modules/auth/permissions";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "../ui";

export function StaffForm({ id, initial }: { id: string | null; initial: StaffInput }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { pending, start, replace, refresh } = useTransitionRouter();
  const dirty = JSON.stringify(v) !== saved;
  useUnsavedWarning(dirty);
  const set = <K extends keyof StaffInput>(k: K, val: StaffInput[K]) => { setV((p) => ({ ...p, [k]: val })); setErrors((e) => ({ ...e, [k]: "" })); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveStaff(id, v);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setMsg({ ok: false, text: r.error });
        const first = Object.keys(r.fieldErrors ?? {})[0];
        if (first) focusField(`staff-${first}`);
        return;
      }
      const next = { ...v, password: "" };
      setV(next); setSaved(JSON.stringify(next)); setErrors({});
      setMsg({ ok: true, text: id ? "Changes saved" : "Login created" });
      if (!id) replace(`/admin/staff/${r.id}`);
      else refresh();
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 sm:space-y-6">
      <Panel title="Login details" description="How this person signs in, and what their role lets them see." bodyClassName="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Name" htmlFor="staff-full_name" required error={errors.full_name}>
            <Input id="staff-full_name" value={v.full_name} maxLength={80} autoComplete="off" onChange={(e) => set("full_name", e.target.value)} />
          </FormRow>
          <FormRow label="Phone" htmlFor="staff-phone" error={errors.phone}>
            <Input id="staff-phone" value={v.phone} maxLength={20} inputMode="tel" onChange={(e) => set("phone", e.target.value)} />
          </FormRow>
          <FormRow label="Email (used to sign in)" htmlFor="staff-email" required error={errors.email}>
            <Input id="staff-email" type="email" value={v.email} maxLength={120} autoComplete="off" onChange={(e) => set("email", e.target.value)} />
          </FormRow>
          <FormRow label="Role" htmlFor="staff-role" required error={errors.role} help={ROLE_HELP[v.role]}>
            <Select id="staff-role" value={v.role} onValueChange={(r) => set("role", r as StaffInput["role"])}
              options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], hint: ROLE_HELP[r] }))} />
          </FormRow>
          <FormRow label={id ? "New password (optional)" : "Password"} htmlFor="staff-password" required={!id} error={errors.password}
            help={id ? "Fill this in only to reset their password. At least 10 characters." : "At least 10 characters. Share it with them privately; they can change it under My account."}>
            <Input id="staff-password" type="password" value={v.password} autoComplete="new-password" onChange={(e) => set("password", e.target.value)} />
          </FormRow>
          <div className="flex min-h-12 items-center rounded-xl border border-line bg-surface/40 px-3.5 py-2.5 md:self-end">
            <Switch checked={v.is_active} onCheckedChange={(c) => set("is_active", c)} label="Can sign in" description="Switch off when someone leaves. Their history stays." />
          </div>
        </div>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={pending} className="max-sm:flex-1">{id ? "Save changes" : "Create login"}</Button>
        <SaveStatus dirty={dirty} msg={msg} isNew={!id} />
      </ActionBar>
    </form>
  );
}
