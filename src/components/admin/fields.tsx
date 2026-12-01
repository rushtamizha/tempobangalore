"use client";

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/booking/datetime-input";
import { DatePicker } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { isoToISTLocal, istLocalToISO } from "@/lib/utils";
import type { FieldDef } from "@/modules/admin/resources";
import { ImagePicker } from "./image-picker";

export type Options = Record<string, { value: string; label: string }[]>;

export function TagsInput({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => { const t = draft.trim(); if (t && !value.includes(t)) onChange([...value, t]); setDraft(""); };
  return (
    <div className="rounded-xl border border-line bg-white p-2 transition-colors focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
      <ul className="mb-1 flex flex-wrap gap-1.5">
        {value.map((t) => (
          <li key={t} className="flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800">
            {t}<button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`}><X className="size-3" /></button>
          </li>
        ))}
      </ul>
      <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} onBlur={add}
        placeholder="Type and press Enter" className="w-full px-1.5 py-1 text-sm outline-none" />
    </div>
  );
}

export function FieldInput({ f, value, onChange, options, id }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void; options: Options; id: string }) {
  const ro = f.readOnly;
  switch (f.type) {
    case "boolean":
      return (
        <div className="flex min-h-12 items-center rounded-xl border border-line/80 bg-surface/40 px-3.5 py-2.5">
          <Switch id={id} checked={Boolean(value)} disabled={ro} onCheckedChange={onChange} label={f.label} description={f.help} />
        </div>
      );
    case "textarea":
      return <Textarea id={id} value={String(value ?? "")} readOnly={ro} maxLength={f.maxLength} onChange={(e) => onChange(e.target.value)} rows={4} />;
    case "richtext":
      return <Textarea id={id} value={String(value ?? "")} readOnly={ro} onChange={(e) => onChange(e.target.value)} rows={14} className="font-mono text-[13px]" placeholder="<h2>Heading</h2><p>Paragraph…</p>" />;
    case "json":
      return <Textarea id={id} value={typeof value === "string" ? value : value == null ? "" : JSON.stringify(value, null, 2)} readOnly={ro} onChange={(e) => onChange(e.target.value)} rows={8} className="font-mono text-[13px]" />;
    case "number":
    case "money":
      return <Input id={id} type="number" inputMode="decimal" step={f.type === "money" ? "0.01" : "1"} min={f.min} max={f.max} value={value === null || value === undefined ? "" : String(value)} readOnly={ro} onChange={(e) => onChange(e.target.value)} />;
    case "select":
      return (
        <Select id={id} value={String(value ?? "")} disabled={ro} onValueChange={onChange} placeholder="Select…"
          options={[...(f.required ? [] : [{ value: "", label: "None" }]), ...f.options!]} />
      );
    case "relation":
      return (
        <Select id={id} value={String(value ?? "")} disabled={ro} onValueChange={onChange} placeholder="Select…"
          options={[...(f.required ? [] : [{ value: "", label: "None" }]), ...(options[f.name] ?? [])]} />
      );
    case "multiselect":
    case "multirelation": {
      const list = f.type === "multiselect" ? f.options! : options[f.name] ?? [];
      const sel = (value as string[]) ?? [];
      return (
        <div id={id} role="group" className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-line bg-white p-2" data-lenis-prevent>
          {list.map((o) => {
            const on = sel.includes(o.value);
            return <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? sel.filter((x) => x !== o.value) : [...sel, o.value])} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${on ? "border-brand-500 bg-brand-50 text-brand-800" : "border-line text-ink/75 hover:border-brand-300"}`}>{on && <span className="size-1.5 rounded-full bg-brand-500" aria-hidden />}{o.label}</button>;
          })}
        </div>
      );
    }
    case "tags":
      return <TagsInput id={id} value={(value as string[]) ?? []} onChange={onChange} />;
    case "date":
      return <DatePicker id={id} size="md" value={String(value ?? "").slice(0, 10)} onChange={onChange} placeholder="Select date" clearable={!f.required && !ro} />;
    case "datetime":
      return ro
        ? <Input id={id} value={value ? isoToISTLocal(String(value)).replace("T", " ") : ""} readOnly />
        // Admin edits may need past dates, so open the full range.
        : <DateTimeInput inputProps={{ id }} title={f.label} min="2000-01-01T00:00" max="2100-12-31T23:45" value={value ? isoToISTLocal(String(value)) : undefined} onChange={(v) => onChange(istLocalToISO(v))} />;
    case "image":
      return ro ? <Input id={id} value={String(value ?? "")} readOnly /> : <ImagePicker id={id} value={String(value ?? "")} onChange={onChange} />;
    case "repeater":
      return <Repeater f={f} value={(value as Record<string, unknown>[]) ?? []} onChange={onChange} options={options} />;
    default:
      return <Input id={id} value={String(value ?? "")} readOnly={ro} maxLength={f.maxLength} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** Simple repeatable editor for arrays of objects (FAQs, stops, links, gallery…). */
export function Repeater({ f, value, onChange, options }: { f: FieldDef; value: Record<string, unknown>[]; onChange: (v: unknown) => void; options: Options }) {
  const blank = () => Object.fromEntries((f.sub ?? []).map((s) => [s.name, s.type === "tags" ? [] : ""]));
  return (
    <div className="space-y-3">
      {value.map((item, i) => (
        <div key={i} className="rounded-xl border border-line/80 bg-surface/40 p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted">
            <span>#{i + 1}</span>
            <div className="flex gap-1">
              <Button type="button" size="sm" variant="ghost" disabled={i === 0} onClick={() => { const n = [...value]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; onChange(n); }} aria-label="Move up"><ArrowUp /></Button>
              <Button type="button" size="sm" variant="ghost" disabled={i === value.length - 1} onClick={() => { const n = [...value]; [n[i + 1], n[i]] = [n[i]!, n[i + 1]!]; onChange(n); }} aria-label="Move down"><ArrowDown /></Button>
              <Button type="button" size="sm" variant="danger-ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 /></Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(f.sub ?? []).map((s) => (
              <label key={s.name} className={`text-xs font-semibold ${s.type === "textarea" || s.wide ? "sm:col-span-2" : ""}`}>
                {s.label}
                <div className="mt-1"><FieldInput f={s} id={`${f.name}-${i}-${s.name}`} value={item[s.name]} onChange={(v) => onChange(value.map((x, j) => (j === i ? { ...x, [s.name]: v } : x)))} options={options} /></div>
              </label>
            ))}
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...value, blank()])}><Plus aria-hidden /> Add {f.label.toLowerCase().replace(/s$/, "")}</Button>
    </div>
  );
}
