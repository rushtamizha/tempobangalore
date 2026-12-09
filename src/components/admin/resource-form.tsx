"use client";

import { useConfirm } from "@/components/admin/confirm";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { deleteRecord, saveRecord } from "@/modules/admin/actions";
import type { FieldDef } from "@/modules/admin/resources";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { FieldInput, type Options } from "./fields";
import { ActionBar, focusField, FormRow, lowerNoun, Panel, SaveStatus } from "./ui";

export function ResourceForm({ resourceKey, id, fields, initial, options, canDelete, readOnly, singular = "record", deleteNote }: {
  resourceKey: string; id: string | null; fields: FieldDef[]; initial: Record<string, unknown>; options: Options; canDelete?: boolean; readOnly?: boolean;
  /** What one record is called, for the delete pop-up, e.g. "FAQ". */
  singular?: string;
  /** What else goes when it's deleted ("Its 2 vehicles are deleted too"), for the delete pop-up. */
  deleteNote?: string | null;
}) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { pending, start, replace, refresh } = useTransitionRouter();
  const ask = useConfirm();
  const sections = [...new Set(fields.map((f) => f.section ?? "Details"))];
  const dirty = !readOnly && JSON.stringify(values) !== saved;
  useUnsavedWarning(dirty);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = Object.fromEntries(fields.filter((f) => !f.readOnly).map((f) => [f.name, values[f.name] ?? (f.type === "boolean" ? false : null)]));
    const snapshot = JSON.stringify(values);
    start(async () => {
      const r = await saveRecord(resourceKey, id, payload);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setMsg({ ok: false, text: r.error });
        const first = fields.find((f) => r.fieldErrors?.[f.name]);
        if (first) focusField(`f-${first.name}`);
        return;
      }
      setErrors({}); setSaved(snapshot); setMsg({ ok: true, text: id ? "Changes saved" : "Created" });
      if (!id && r.id) replace(`/admin/${resourceKey}/${r.id}`);
      else refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4 sm:space-y-6" noValidate>
      {sections.map((s) => (
        <Panel key={s} title={s}>
          <fieldset className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
            <legend className="sr-only">{s}</legend>
            {fields.filter((f) => (f.section ?? "Details") === s).map((f) => {
              const id_ = `f-${f.name}`;
              const wide = f.wide || f.type === "richtext" || f.type === "repeater";
              // Switches carry their own label and help text.
              return f.type === "boolean" ? (
                <FormRow key={f.name} wide={wide} error={errors[f.name]}>
                  <FieldInput f={f} id={id_} value={values[f.name]} onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))} options={options} />
                </FormRow>
              ) : (
                <FormRow key={f.name} label={f.label} htmlFor={id_} required={f.required} help={f.help} error={errors[f.name]} wide={wide}>
                  <FieldInput f={f} id={id_} value={values[f.name]} onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))} options={options} />
                </FormRow>
              );
            })}
          </fieldset>
        </Panel>
      ))}
      {!readOnly && (
        <ActionBar>
          <Button type="submit" loading={pending} className="max-sm:flex-1">{id ? "Save changes" : "Create"}</Button>
          <SaveStatus dirty={dirty} msg={msg} isNew={!id} />
          {id && canDelete && (
            <Button type="button" variant="danger-soft" className="sm:ml-auto" disabled={pending} onClick={async () => {
              const noun = lowerNoun(singular);
              const description = [deleteNote, fields.some((f) => f.type === "image") ? "Its image is deleted from storage too." : "", "This can't be undone."].filter(Boolean).join(" ");
              if (!(await ask({ title: `Delete this ${noun}?`, description, confirmLabel: `Delete ${noun}`, danger: true }))) return;
              start(async () => {
                const r = await deleteRecord(resourceKey, id);
                if (r.ok) replace(`/admin/${resourceKey}`);
                else setMsg({ ok: false, text: r.error });
              });
            }}>Delete</Button>
          )}
        </ActionBar>
      )}
    </form>
  );
}
