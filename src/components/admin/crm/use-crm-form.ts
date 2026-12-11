"use client";

import { useState } from "react";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import type { Result } from "@/modules/crm/server/common";
import { focusField } from "../ui";

export type Msg = { ok: boolean; text: string; /** A failed save that pointed at fields. */ fields?: boolean } | null;

/** Form state for CRM screens: values, dirty check, field errors and one save message. */
export function useCrmForm<T>(initial: T, idPrefix: string, warnOnLeave = true) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const router = useTransitionRouter();
  const dirty = JSON.stringify(v) !== saved;
  useUnsavedWarning(warnOnLeave && dirty);

  /** Replace the values and treat them as saved (after closing a small form). */
  const reset = (next: T) => { setV(next); setSaved(JSON.stringify(next)); setErrors({}); };

  const set = (patch: Partial<T>) => {
    setV((p) => ({ ...p, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k];
      return next;
    });
  };

  /** Drop field errors: all of them, or the ones whose key passes `match` (e.g. a nested field that was just edited). */
  const clearErrors = (match?: (key: string) => boolean) => setErrors((e) => {
    const next = match ? Object.fromEntries(Object.entries(e).filter(([k]) => !match(k))) : {};
    return Object.keys(next).length === Object.keys(e).length ? e : next;
  });

  /** Run a save; on success mark the form clean and refresh the page data. */
  const save = (action: () => Promise<Result<unknown>>, okText: string, after?: (r: Extract<Result<unknown>, { ok: true }>) => void) => {
    router.start(async () => {
      const r = await action();
      if (!r.ok) {
        const first = Object.keys(r.fieldErrors ?? {})[0];
        setErrors(r.fieldErrors ?? {});
        setMsg({ ok: false, text: r.error, fields: Boolean(first) });
        if (first) focusField(`${idPrefix}-${first}`);
        return;
      }
      setSaved(JSON.stringify(v));
      setErrors({});
      setMsg({ ok: true, text: okText });
      if (after) after(r);
      else router.refresh();
    });
  };

  // A failed save's message goes once the fields it pointed at are fixed or removed.
  const shown = msg && !msg.ok && msg.fields && !Object.keys(errors).length ? null : msg;

  return { v, setV, set, reset, errors, clearErrors, msg: shown, setMsg, dirty, pending: router.pending, save, router, fid: (k: string) => `${idPrefix}-${k}` };
}

/** Run a one-off action (issue, record, void…) with its own pending state and message. */
export function useCrmAction() {
  const router = useTransitionRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const run = (action: () => Promise<Result<unknown>>, okText: string, after?: (r: Extract<Result<unknown>, { ok: true }>) => void) => {
    router.start(async () => {
      const r = await action();
      if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
      setMsg({ ok: true, text: okText });
      if (after) after(r);
      else router.refresh();
    });
  };
  return { run, msg, setMsg, pending: router.pending, router };
}
