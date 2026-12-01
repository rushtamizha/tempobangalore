"use client";

import {
  ArrowDown, ArrowUp, BadgeCheck, Bus, CalendarCheck, ChevronDown, Columns3, HelpCircle, Images, IndianRupee, Landmark,
  Link2, ListOrdered, Megaphone, Plus, Route, Trash2, Type, X, type LucideIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SECTION_KINDS } from "@/modules/admin/section-fields";
import { FieldInput } from "./fields";
import { RichTextEditor, type LinkOption } from "./rich-text-editor";
import { FormRow } from "./ui";

export interface PageBlock { id?: string; key: number; kind: string; heading: string; is_enabled: boolean; data: Record<string, unknown> }
type Option = { value: string; label: string };

const ICONS: Record<string, LucideIcon> = {
  rich_text: Type, gallery: Images, pricing_table: IndianRupee, vehicle_cards: Bus, itinerary: ListOrdered, attractions: Landmark,
  route_info: Route, faq: HelpCircle, internal_links: Link2, cta: Megaphone, benefits: BadgeCheck, comparison: Columns3, booking_form: CalendarCheck,
};
/** Blocks whose own fields carry the heading, so the shared "heading above" box would only confuse. */
const NO_HEADING = new Set(["cta"]);

let nextKey = 1_000_000;
export const newBlockKey = () => nextKey++;

/**
 * Extra parts of an SEO page, shown below the main content in this order. Changes are held by the page
 * form and saved together with the page.
 */
export function PageBlocksEditor({ blocks, onChange, categoryOptions, modelOptions, links, error }: {
  blocks: PageBlock[];
  onChange: (blocks: PageBlock[]) => void;
  categoryOptions: Option[];
  modelOptions: Option[];
  links: LinkOption[];
  error?: string;
}) {
  const [adding, setAdding] = useState(false);
  // New blocks open; saved ones start folded so a long page stays easy to scan.
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);

  const update = (i: number, patch: Partial<PageBlock>) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const toggle = (key: number) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const add = (kind: string) => {
    const key = newBlockKey();
    onChange([...blocks, { key, kind, heading: "", is_enabled: true, data: {} }]);
    setOpen((s) => new Set(s).add(key));
    setAdding(false);
    // Bring the new block into view once it renders.
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  return (
    <div className="space-y-3">
      <div ref={listRef} className="space-y-3">
        {blocks.map((b, i) => {
          const def = SECTION_KINDS.find((k) => k.kind === b.kind);
          const Icon = ICONS[b.kind] ?? Type;
          const isOpen = open.has(b.key);
          const bodyId = `block-${b.key}`;
          return (
            <section key={b.key} id={i === 0 ? "page-blocks" : undefined} tabIndex={-1} className={cn("rounded-2xl border bg-white transition-colors", b.is_enabled ? "border-line" : "border-dashed border-line bg-surface/50")}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 p-2 pl-3 sm:p-3 sm:pl-4">
                <button type="button" onClick={() => toggle(b.key)} aria-expanded={isOpen} aria-controls={bodyId} className="flex min-w-0 flex-1 basis-48 items-center gap-3 text-left">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", b.is_enabled ? "bg-brand-50 text-brand-600" : "bg-line/60 text-muted")}><Icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{def?.label ?? b.kind}{!b.is_enabled && <span className="font-normal text-muted"> · hidden</span>}</span>
                    <span className="block truncate text-xs text-muted">{b.heading || summary(b) || def?.description}</span>
                  </span>
                  <ChevronDown className={cn("ml-auto size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                </button>
                <div className="ml-auto flex items-center">
                  <span className="mr-1 flex items-center" title={b.is_enabled ? "Shown on the page" : "Hidden from the page"}>
                    <Switch checked={b.is_enabled} onCheckedChange={(v) => update(i, { is_enabled: v })} aria-label="Show this block on the page" />
                  </span>
                  <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></IconButton>
                  <IconButton label="Move down" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown /></IconButton>
                  <IconButton danger label="Remove block" onClick={() => { if (confirm(`Remove this ${def?.label.toLowerCase() ?? "block"} block?`)) onChange(blocks.filter((_, j) => j !== i)); }}><Trash2 /></IconButton>
                </div>
              </header>
              {isOpen && (
                <div id={bodyId} className="space-y-4 border-t border-line/70 p-3 sm:p-4">
                  {def?.description && <p className="text-xs text-muted">{def.description}</p>}
                  {!NO_HEADING.has(b.kind) && (
                    <FormRow label="Heading above the block (optional)" htmlFor={`${bodyId}-heading`}>
                      <Input id={`${bodyId}-heading`} value={b.heading} maxLength={200} onChange={(e) => update(i, { heading: e.target.value })} placeholder={headingHint(b.kind)} />
                    </FormRow>
                  )}
                  <BlockFields block={b} onData={(data) => update(i, { data })} categoryOptions={categoryOptions} modelOptions={modelOptions} links={links} idBase={bodyId} />
                </div>
              )}
            </section>
          );
        })}
      </div>

      {!blocks.length && (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          No blocks yet. Add vehicle cards, a fare table, photos, trip stops and more.
        </p>
      )}
      {error && <p className="text-xs font-medium text-red-600" role="alert">{error}</p>}

      <Button type="button" variant="secondary" onClick={() => setAdding(true)} className="w-full sm:w-auto"><Plus aria-hidden /> Add a block</Button>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent side="bottom" title="Add a block" description="Blocks show below the main content, in the order you set." className="md:max-w-2xl">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SECTION_KINDS.map((k) => {
              const Icon = ICONS[k.kind] ?? Type;
              return (
                <li key={k.kind}>
                  <button type="button" onClick={() => add(k.kind)} className="flex h-full w-full items-start gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50 focus-visible:border-brand-400">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-4" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{k.label}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{k.description}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BlockFields({ block, onData, categoryOptions, modelOptions, links, idBase }: {
  block: PageBlock; onData: (d: Record<string, unknown>) => void; categoryOptions: Option[]; modelOptions: Option[]; links: LinkOption[]; idBase: string;
}) {
  const d = block.data;
  const set = (name: string, v: unknown) => onData({ ...d, [name]: v });

  if (block.kind === "rich_text") {
    return <RichTextEditor compact value={typeof d.html === "string" ? d.html : ""} onChange={(html) => set("html", html)} links={links} />;
  }
  if (block.kind === "comparison") {
    return <ComparisonFields columns={Array.isArray(d.columns) ? (d.columns as string[]) : []} rows={Array.isArray(d.rows) ? (d.rows as string[][]) : []} onChange={(columns, rows) => onData({ ...d, columns, rows })} idBase={idBase} />;
  }
  const def = SECTION_KINDS.find((k) => k.kind === block.kind);
  if (!def?.fields.length) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {def.fields.map((f) => {
        const field = f.name === "categorySlug" ? { ...f, options: categoryOptions } : f.name === "modelSlugs" ? { ...f, options: modelOptions } : f;
        const wide = ["repeater", "textarea", "multiselect"].includes(f.type);
        const value = f.type === "number" && typeof d[f.name] === "number" ? String(d[f.name]) : d[f.name] ?? (f.type === "repeater" || f.type === "multiselect" ? [] : "");
        return (
          <FormRow key={f.name} label={f.type === "repeater" ? undefined : f.label} htmlFor={`${idBase}-${f.name}`} wide={wide}>
            <FieldInput f={field} id={`${idBase}-${f.name}`} value={value} options={{}}
              onChange={(v) => set(f.name, f.type === "number" ? (v === "" ? undefined : Number(v)) : v)} />
          </FormRow>
        );
      })}
    </div>
  );
}

/** Comparison table as plain inputs: column headings, then one card per row with a box per column. */
function ComparisonFields({ columns, rows, onChange, idBase }: { columns: string[]; rows: string[][]; onChange: (c: string[], r: string[][]) => void; idBase: string }) {
  const cols = columns.length ? columns : ["", ""];
  const setCol = (i: number, v: string) => onChange(cols.map((c, j) => (j === i ? v : c)), rows);
  const addCol = () => onChange([...cols, ""], rows.map((r) => [...r, ""]));
  const removeCol = (i: number) => onChange(cols.filter((_, j) => j !== i), rows.map((r) => r.filter((_, j) => j !== i)));
  const setCell = (r: number, c: number, v: string) => onChange(cols, rows.map((row, j) => (j === r ? cols.map((_, k) => (k === c ? v : row[k] ?? "")) : row)));

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-ink/85">Column headings</p>
        <p className="mb-2 text-xs text-muted">The first column names each row, e.g. Feature · Tempo Traveller · Force Urbania.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {cols.map((c, i) => (
            <div key={i} className="flex gap-1">
              <Input id={i === 0 ? `${idBase}-columns` : undefined} aria-label={`Column ${i + 1} heading`} value={c} placeholder={`Column ${i + 1}`} onChange={(e) => setCol(i, e.target.value)} />
              {cols.length > 2 && <IconButton danger label={`Remove column ${i + 1}`} onClick={() => removeCol(i)}><X /></IconButton>}
            </div>
          ))}
        </div>
        {cols.length < 6 && <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={addCol}><Plus aria-hidden /> Add column</Button>}
      </div>
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-ink/85">Rows</p>
        {rows.map((row, r) => (
          <div key={r} className="rounded-xl border border-line/80 bg-surface/40 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted">Row {r + 1}</span>
              <IconButton danger label={`Remove row ${r + 1}`} onClick={() => onChange(cols, rows.filter((_, j) => j !== r))}><Trash2 /></IconButton>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {cols.map((c, k) => (
                <label key={k} className="text-xs font-medium text-muted">
                  {c || `Column ${k + 1}`}
                  <Input className="mt-1" value={row[k] ?? ""} onChange={(e) => setCell(r, k, e.target.value)} />
                </label>
              ))}
            </div>
          </div>
        ))}
        <Button type="button" variant="secondary" size="sm" onClick={() => onChange(cols, [...rows, cols.map(() => "")])}><Plus aria-hidden /> Add row</Button>
      </div>
    </div>
  );
}

function IconButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg sm:size-9 transition-colors disabled:opacity-30 [&_svg]:size-4",
        danger ? "text-red-500 hover:bg-red-50 hover:text-red-600" : "text-muted hover:bg-surface hover:text-ink")}>
      {children}
    </button>
  );
}

/** One-line summary for a folded block, from its first meaningful field. */
function summary(b: PageBlock) {
  const d = b.data;
  const count = (k: string, word: string) => (Array.isArray(d[k]) && (d[k] as unknown[]).length ? `${(d[k] as unknown[]).length} ${word}${(d[k] as unknown[]).length > 1 ? "s" : ""}` : "");
  switch (b.kind) {
    case "rich_text": return typeof d.html === "string" ? d.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) : "";
    case "cta": return typeof d.title === "string" ? d.title : "";
    case "gallery": return count("images", "photo");
    case "itinerary": return count("stops", "stop");
    case "attractions": return count("items", "place");
    case "internal_links": return count("links", "link");
    case "benefits": return count("items", "point");
    case "comparison": return count("rows", "row");
    case "vehicle_cards": case "pricing_table": return Array.isArray(d.modelSlugs) && d.modelSlugs.length ? count("modelSlugs", "vehicle") : "";
    default: return "";
  }
}

function headingHint(kind: string) {
  return ({ pricing_table: "e.g. Current fares", vehicle_cards: "e.g. Vehicles for weddings", gallery: "e.g. Photos", itinerary: "e.g. Stops on the way",
    attractions: "e.g. Places to visit in Coorg", internal_links: "e.g. Related services", benefits: "e.g. Before you book", comparison: "e.g. Side by side",
    faq: "e.g. Questions about this trip", booking_form: "e.g. Check fares for your dates" } as Record<string, string>)[kind] ?? "";
}
