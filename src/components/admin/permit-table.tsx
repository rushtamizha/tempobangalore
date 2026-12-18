"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { andList } from "@/lib/utils";
import { savePermitsAction } from "@/modules/admin/permit-actions";
import { INDIAN_STATES, STATE_PLACES } from "@/modules/fares/states";
import { NumField, type Num } from "./crm/price-fields";
import { useCrmForm, type Msg } from "./crm/use-crm-form";
import { TagsInput } from "./fields";
import { ActionBar, focusField, FormRow, SaveStatus } from "./ui";

export type PermitRow = { id: string | null; state_name: string; amount: Num; keywords: string[] };
/** `key` stays with a row while others are removed, so its boxes keep their place. */
type Row = PermitRow & { key: number };

// Trips start in Bengaluru, so Karnataka never needs a permit.
const STATES = INDIAN_STATES.filter((s) => s !== "Karnataka");
const placesOf = (state: string) => STATE_PLACES[state as keyof typeof STATE_PLACES] ?? [];
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The State permits list, one card per state with one Save. A trip whose destination is in a listed state has that
 * state's permit added to the fare.
 */
export function PermitTable({ initial }: { initial: PermitRow[] }) {
  const f = useCrmForm({ rows: initial.map((r, key): Row => ({ ...r, key })) }, "pm");
  const { v, errors: e, msg, fid } = f;
  const nextKey = useRef(initial.length);
  const shown = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || msg.ok || shown.current === msg) return;
    shown.current = msg;
    const first = Object.keys(e)[0];
    if (first) focusField(fid(first));
  }, [msg, e, fid]);

  const patch = (i: number, p: Partial<PermitRow>) => {
    f.setV((x) => ({ rows: x.rows.map((r, n) => (n === i ? { ...r, ...p } : r)) }));
    f.clearErrors((k) => k.startsWith(`rows.${i}.`));
  };
  // A new state brings its usual places, unless the places were already changed by hand.
  const setState = (i: number, state: string) => {
    const r = v.rows[i]!;
    patch(i, { state_name: state, ...((!r.keywords.length || same(r.keywords, placesOf(r.state_name))) && { keywords: placesOf(state) }) });
  };
  const add = () => {
    const key = nextKey.current++;
    f.setV((x) => ({ rows: [...x.rows, { key, id: null, state_name: "", amount: null, keywords: [] }] }));
    requestAnimationFrame(() => focusField(fid(`rows.${v.rows.length}.state_name`)));
  };
  const remove = (i: number) => {
    f.setV((x) => ({ rows: x.rows.filter((_, n) => n !== i) }));
    f.clearErrors((k) => k.startsWith("rows."));
  };

  const listed = v.rows.map((r) => r.state_name).filter(Boolean);
  const errorCount = Object.keys(e).length;
  const status: Msg = errorCount ? { ok: false, text: `${errorCount} ${errorCount === 1 ? "box needs" : "boxes need"} fixing` } : msg;
  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    f.save(() => savePermitsAction({ rows: v.rows.map(({ id, state_name, amount, keywords }) => ({ id, state_name, amount, keywords })) }), "Permits saved");
  };

  return (
    <form noValidate onSubmit={save} className="space-y-4 sm:space-y-6">
      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <header className="border-b border-line px-4 py-3 sm:px-5 sm:py-4">
          <h2 className="text-sm font-semibold text-ink sm:text-[15px]">{listed.length ? `${listed.length} ${listed.length === 1 ? "state" : "states"}: ${andList([...listed].sort())}` : "No states yet"}</h2>
          <p className="mt-0.5 text-xs text-muted">
            A trip whose destination is in one of these states gets the permit added to the fare, for every vehicle. Customers see it as its own line, with GST like the rest of the fare. Trips to other states show the permit as extra.
          </p>
        </header>

        <div className="space-y-2.5 p-4 sm:p-5">
          {v.rows.map((r, i) => (
            <div key={r.key} className="rounded-lg bg-surface/60 p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-ink/80">{r.state_name || `State ${i + 1}`}</span>
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${r.state_name || `state ${i + 1}`}`}
                  className="text-xs font-medium text-muted transition-colors hover:text-red-600">Remove</button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
                <FormRow label="State" htmlFor={fid(`rows.${i}.state_name`)} error={e[`rows.${i}.state_name`]}>
                  <Select id={fid(`rows.${i}.state_name`)} value={r.state_name || undefined} placeholder="Choose the state" aria-invalid={e[`rows.${i}.state_name`] ? true : undefined}
                    onValueChange={(s) => setState(i, s)}
                    options={STATES.map((s) => ({ value: s, label: s, disabled: s !== r.state_name && listed.includes(s), hint: s !== r.state_name && listed.includes(s) ? "Already listed" : undefined }))} />
                </FormRow>
                <div className="sm:pt-[3px]">
                  <NumField id={fid(`rows.${i}.amount`)} label="Permit amount" prefix="₹" value={r.amount} error={e[`rows.${i}.amount`]} onChange={(amount) => patch(i, { amount })} />
                </div>
              </div>
              <div className="mt-3">
                <FormRow label="Places in this state" htmlFor={fid(`rows.${i}.keywords`)} error={e[`rows.${i}.keywords`]}
                  help={`A trip to one of these places gets the permit even when the search doesn't name ${r.state_name || "the state"}. Add a place the same way, or remove one with its ×.`}>
                  <TagsInput id={fid(`rows.${i}.keywords`)} value={r.keywords} onChange={(keywords) => patch(i, { keywords })} />
                </FormRow>
              </div>
            </div>
          ))}
          {!v.rows.length && <p className="text-sm text-muted">With no states listed, every trip shows the state permit as extra.</p>}
          {v.rows.length < STATES.length && (
            <Button type="button" variant="outline" size="sm" className="h-10 bg-white" onClick={add}><Plus aria-hidden /> Add a state</Button>
          )}
        </div>
      </section>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save permits</Button>
        <SaveStatus dirty={f.dirty} msg={status} />
      </ActionBar>
    </form>
  );
}
