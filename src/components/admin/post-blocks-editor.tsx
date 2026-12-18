"use client";

import {
  ArrowDown, ArrowUp, BusFront, CalendarCheck, Heading2, ImageIcon, Lightbulb, List, MapPin, MousePointerClick, Pilcrow, Plus,
  Quote, Table2, Trash2, type LucideIcon,
} from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { BOOKABLE_TRIPS, TRIP_LABELS, type BookableTrip } from "@/modules/bookings/schemas";
import {
  BOOKING_TEXT, bookingTitle, NEW_BLOCK, normalizeHref, NOTE_LABELS, NOTE_TONES, plainText, type Block, type BlockOf, type BlockType, type NoteTone,
} from "@/modules/cms/blog-blocks";
import { PostTable } from "@/components/blog/post-table";
import { TABLE_MAX_COLUMNS, TABLE_MAX_ROWS, tableToText, textToTable } from "@/modules/cms/table-text";
import { useConfirm } from "./confirm";
import { ImagePicker } from "./image-picker";
import { InlineTextField, type LinkOption } from "./inline-text-field";
import { FormRow } from "./ui";

/** A block plus a key that stays the same while the block moves up and down. */
export type EditorBlock = Block & { key: number };
export interface CategoryOption { slug: string; name: string }
export interface VehicleOption { slug: string; name: string; category: string }

interface Kind { type: BlockType; label: string; icon: LucideIcon; text: string }

/** In the order of the add bar: writing first, then the trip blocks, then the extras. */
const KINDS: Kind[] = [
  { type: "heading", label: "Heading", icon: Heading2, text: "Starts a new part of the post. Shows in the post's contents list." },
  { type: "paragraph", label: "Paragraph", icon: Pilcrow, text: "Text with bold, italic and links." },
  { type: "list", label: "List", icon: List, text: "Bullet points, or numbered steps." },
  { type: "image", label: "Photo", icon: ImageIcon, text: "A photo with a short description and an optional caption." },
  { type: "place", label: "Place", icon: MapPin, text: "A place to visit: photo, what to see, distance from Bangalore and the best time to go." },
  { type: "vehicles", label: "Vehicles", icon: BusFront, text: "Vehicle type cards as on the home page, or single vehicles, with today's fares." },
  { type: "booking", label: "Book a trip", icon: CalendarCheck, text: "A box with a Check fares button. It opens the booking form with the place filled in." },
  { type: "table", label: "Table", icon: Table2, text: "Rows and columns, such as distances, timings or two vehicles side by side." },
  { type: "button", label: "Button", icon: MousePointerClick, text: "A button that opens a page on this site or another site." },
  { type: "quote", label: "Quote", icon: Quote, text: "Someone's words with their name. Use a customer's words exactly as they wrote them." },
  { type: "note", label: "Note", icon: Lightbulb, text: "A tip, a good-to-know or an important point, in a coloured box." },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.type, k])) as Record<BlockType, Kind>;

/**
 * Enter in a one-line box would save the whole post. Keep it in the box. Pop-ups such as Add a link sit outside
 * the row on the page but still pass their key presses up to it, so leave their Enter alone: it sends their form.
 */
const keepEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.currentTarget.contains(e.target)) e.preventDefault();
};

const untouched = (b: EditorBlock) => {
  const copy: Partial<EditorBlock> = { ...b };
  delete copy.key;
  return JSON.stringify(copy) === JSON.stringify(NEW_BLOCK[b.type]());
};

/**
 * The post's content as a list of blocks. Each block has its own fields, can move up and down, and can have
 * a new block added below it. Changes are held by the post form and saved with the post.
 */
export function PostBlocksEditor({ blocks, onChange, newKey, categories, vehicles, links, error, errorIndex }: {
  blocks: EditorBlock[];
  onChange: (blocks: EditorBlock[]) => void;
  newKey: () => number;
  categories: CategoryOption[];
  vehicles: VehicleOption[];
  links: LinkOption[];
  error?: string;
  errorIndex?: number | null;
}) {
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const ask = useConfirm();
  const linksId = useId();

  const setAt = (i: number, b: Block) => onChange(blocks.map((x, j) => (j === i ? { ...b, key: x.key } : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const add = (type: BlockType, at = blocks.length) => {
    const next = [...blocks];
    next.splice(at, 0, { ...NEW_BLOCK[type](), key: newKey() });
    onChange(next);
    setInsertAt(null);
    // Bring the new block into view and put the cursor in its first box.
    requestAnimationFrame(() => {
      const el = document.getElementById(`post-block-${at}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("input:not([type=file]):not([type=hidden]), textarea")?.focus({ preventScroll: true });
    });
  };
  const remove = async (i: number) => {
    const b = blocks[i]!;
    const label = KIND[b.type].label.toLowerCase();
    if (!untouched(b) && !(await ask({ title: `Remove this ${label} block?`, description: "It leaves the post when you save.", confirmLabel: "Remove block", danger: true }))) return;
    onChange(blocks.filter((_, j) => j !== i));
  };

  return (
    <div className="space-y-3">
      <datalist id={linksId}>{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>

      {blocks.length === 0 && (
        <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          No blocks yet. Start with a paragraph, then add places, vehicles and a booking box.
        </p>
      )}

      <ol className="space-y-3">
        {blocks.map((b, i) => {
          const kind = KIND[b.type];
          const sub = summary(b, categories);
          return (
            <li key={b.key} id={`post-block-${i}`} tabIndex={-1} onKeyDown={keepEnter}
              className={cn("min-w-0 scroll-mt-24 rounded-2xl border bg-white outline-none transition-shadow", errorIndex === i ? "border-red-300 ring-4 ring-red-50" : "border-line")}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-3 sm:pl-4">
                <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                  <span className="w-5 shrink-0 text-xs font-medium text-muted tabular-nums">{i + 1}</span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <kind.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{kind.label}</span>
                    {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
                  </span>
                </div>
                <div className="ml-auto flex items-center">
                  <RowButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></RowButton>
                  <RowButton label="Move down" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown /></RowButton>
                  <RowButton label="Add a block below" onClick={() => setInsertAt(i + 1)}><Plus /></RowButton>
                  <RowButton danger label="Remove block" onClick={() => remove(i)}><Trash2 /></RowButton>
                </div>
              </header>
              <div className="space-y-4 p-3 sm:p-4">
                <BlockFields block={b} onChange={(next) => setAt(i, next)} idBase={`post-block-${i}`} categories={categories} vehicles={vehicles} links={links} linksId={linksId} />
              </div>
            </li>
          );
        })}
      </ol>

      {error && <p className="text-xs font-medium text-red-600" role="alert">{error}</p>}

      <div className="rounded-2xl border border-dashed border-line p-3 sm:p-4">
        <p className="mb-1.5 text-[13px] font-medium text-ink/75">Add a block</p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {KINDS.map((k) => (
            <button key={k.type} type="button" title={k.text} onClick={() => add(k.type)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink/80 transition-colors hover:border-brand-300 hover:bg-brand-50/50 hover:text-ink">
              <k.icon className="size-4 text-ink/50" aria-hidden />
              {k.label}
            </button>
          ))}
        </div>
      </div>

      <Dialog open={insertAt !== null} onOpenChange={(o) => !o && setInsertAt(null)}>
        <DialogContent side="bottom" title="Add a block" description={insertAt === null ? undefined : `It goes in as block ${insertAt + 1}.`} className="sm:max-w-2xl">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {KINDS.map((k) => (
              <li key={k.type}>
                <button type="button" onClick={() => add(k.type, insertAt ?? blocks.length)}
                  className="flex h-full w-full items-start gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50 focus-visible:border-brand-400">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><k.icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{k.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{k.text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-30 sm:size-9 [&_svg]:size-4",
        danger ? "text-red-500 hover:bg-red-50 hover:text-red-600" : "text-muted hover:bg-surface hover:text-ink")}>
      {children}
    </button>
  );
}

/** One line under the block's name, so a long post is easy to scan. */
function summary(b: Block, categories: CategoryOption[]) {
  const cut = (s: string) => (s.length > 70 ? `${s.slice(0, 70)}…` : s);
  const count = (n: number, word: string) => (n ? `${n} ${word}${n > 1 ? "s" : ""}` : "");
  switch (b.type) {
    case "heading": return b.level === 3 ? `Subheading${b.text ? `: ${cut(b.text)}` : ""}` : cut(b.text);
    case "paragraph": case "quote": return cut(plainText(b.text));
    case "list": return count(b.items.filter((x) => x.trim()).length, "point");
    case "table": return cut(b.caption) || count(b.rows.length, "row");
    case "image": return cut(b.alt || b.caption);
    case "button": return b.label;
    case "note": return cut(b.title || plainText(b.text));
    case "place": return b.name;
    case "vehicles":
      return b.show === "categories"
        ? (b.categories.length ? categories.filter((c) => b.categories.includes(c.slug)).map((c) => c.name).join(", ") : "Every vehicle type")
        : (count(b.models.length, "vehicle") || "Every vehicle");
    case "booking": return bookingTitle(b);
  }
}

/**
 * The table typed as text: one row per line with | between cells, the first line for the column headings. The box
 * keeps exactly what was typed while the block gets the cells, and the preview shows the table as the post will.
 */
function TableTextField({ id, block, onChange }: { id: string; block: BlockOf<"table">; onChange: (columns: string[], rows: string[][]) => void }) {
  const [text, setText] = useState(() => tableToText(block.columns, block.rows));
  const table = textToTable(text);
  const lines = text.split(/\r?\n/);
  const wide = lines.findIndex((l) => textToTable(l).columns.length > TABLE_MAX_COLUMNS);
  const error = wide >= 0 ? `Up to ${TABLE_MAX_COLUMNS} columns. Line ${wide + 1} has ${textToTable(lines[wide]!).columns.length} cells.`
    : table.rows.length > TABLE_MAX_ROWS ? `Up to ${TABLE_MAX_ROWS} rows. This table has ${table.rows.length}.` : undefined;
  return (
    <>
      <FormRow label="Rows" htmlFor={id} error={error} help="One row per line, with | between cells. The first line holds the column headings.">
        <Textarea id={id} value={text} rows={Math.min(14, Math.max(4, lines.length + 1))} spellCheck={false} aria-invalid={error ? true : undefined}
          placeholder={"Place | Distance | Drive time\nNandi Hills | 60 km | 1.5 hours\nCoorg | 265 km | 6 hours"}
          onChange={(e) => {
            setText(e.target.value);
            const t = textToTable(e.target.value);
            onChange(t.columns, t.rows);
          }} />
      </FormRow>
      {table.columns.length > 0 && (
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink/75">Preview</p>
          {table.rows.length ? (
            // inert: links in the preview don't open, and screen readers skip the copy of the table.
            <div inert className="prose-tib max-w-none overflow-hidden rounded-xl border border-line bg-white px-4 py-3 [&_figure]:my-0 [&_table]:min-w-0">
              <PostTable block={{ caption: block.caption, ...table }} />
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-line px-4 py-3 text-xs text-muted">Add rows under the headings, one per line.</p>
          )}
        </div>
      )}
    </>
  );
}

/** The fields of one text block, also used by the company and policy page editor (page-blocks-editor.tsx). */
export function BlockFields({ block: b, onChange, idBase, categories, vehicles, links, linksId }: {
  block: Block; onChange: (b: Block) => void; idBase: string; categories: CategoryOption[]; vehicles: VehicleOption[]; links: LinkOption[]; linksId: string;
}) {
  const id = (name: string) => `${idBase}-${name}`;
  switch (b.type) {
    case "heading":
      return (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select aria-label="Heading size" value={String(b.level)} onValueChange={(v) => onChange({ ...b, level: v === "3" ? 3 : 2 })} className="sm:w-44"
            options={[{ value: "2", label: "Heading", hint: "A main part of the post" }, { value: "3", label: "Subheading", hint: "Splits a part further" }]} />
          <Input id={id("text")} aria-label="Heading text" value={b.text} maxLength={200} placeholder="e.g. How to reach Nandi Hills" className="font-semibold"
            onChange={(e) => onChange({ ...b, text: e.target.value })} />
        </div>
      );
    case "paragraph":
      return <InlineTextField id={id("text")} label="Paragraph" value={b.text} rows={5} links={links} placeholder="Write a paragraph. Select words, then tap B, I or Link." onChange={(text) => onChange({ ...b, text })} />;
    case "list":
      return (
        <>
          <InlineTextField id={id("items")} label="Points, one per line" value={b.items.join("\n")} rows={5} links={links}
            placeholder={"One point per line\nPress Enter for the next point"} onChange={(v) => onChange({ ...b, items: v.split("\n") })} />
          <Checkbox checked={b.ordered} onCheckedChange={(ordered) => onChange({ ...b, ordered })} label="Numbered list" description="For steps in order. Leave it off for bullet points." />
        </>
      );
    case "table":
      return (
        <>
          <FormRow label="Table title (optional)" htmlFor={id("caption")}>
            <Input id={id("caption")} value={b.caption} maxLength={200} placeholder="e.g. Distances from Bangalore" onChange={(e) => onChange({ ...b, caption: e.target.value })} />
          </FormRow>
          <TableTextField id={id("rows")} block={b} onChange={(columns, rows) => onChange({ ...b, columns, rows })} />
        </>
      );
    case "image":
      return (
        <>
          <ImagePicker id={id("src")} value={b.src} onChange={(src) => onChange({ ...b, src })} folder="blog" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormRow label="What the photo shows" htmlFor={id("alt")} help="For Google and screen readers, e.g. Urbania parked at Nandi Hills.">
              <Input id={id("alt")} value={b.alt} maxLength={160} onChange={(e) => onChange({ ...b, alt: e.target.value })} />
            </FormRow>
            <FormRow label="Caption (optional)" htmlFor={id("caption")} help="Shown under the photo.">
              <Input id={id("caption")} value={b.caption} maxLength={300} onChange={(e) => onChange({ ...b, caption: e.target.value })} />
            </FormRow>
          </div>
        </>
      );
    case "button":
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Button text" htmlFor={id("label")}>
            <Input id={id("label")} value={b.label} maxLength={60} onChange={(e) => onChange({ ...b, label: e.target.value })} />
          </FormRow>
          <FormRow label="Opens" htmlFor={id("href")} help="/book opens the booking form. Pick a page or paste a full address.">
            <Input id={id("href")} list={linksId} value={b.href} maxLength={500} autoComplete="off" placeholder="/book or https://…"
              onChange={(e) => onChange({ ...b, href: e.target.value })} onBlur={() => onChange({ ...b, href: normalizeHref(b.href) })} />
          </FormRow>
        </div>
      );
    case "quote":
      return (
        <>
          <InlineTextField id={id("text")} label="Quote" value={b.text} rows={3} links={links} placeholder="Their words, exactly as they said or wrote them" onChange={(text) => onChange({ ...b, text })} />
          <FormRow label="Name (optional)" htmlFor={id("cite")}>
            <Input id={id("cite")} value={b.cite} maxLength={120} placeholder="e.g. Priya, family trip to Coorg" onChange={(e) => onChange({ ...b, cite: e.target.value })} />
          </FormRow>
        </>
      );
    case "note":
      return (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[13rem_minmax(0,1fr)]">
            <FormRow label="Style" htmlFor={id("tone")}>
              <Select id={id("tone")} value={b.tone} onValueChange={(tone) => onChange({ ...b, tone: tone as NoteTone })}
                options={NOTE_TONES.map((t) => ({ value: t, label: `${NOTE_LABELS[t]} (${{ tip: "green", info: "blue", warning: "amber" }[t]})` }))} />
            </FormRow>
            <FormRow label="Title (optional)" htmlFor={id("title")}>
              <Input id={id("title")} value={b.title} maxLength={120} placeholder={NOTE_LABELS[b.tone]} onChange={(e) => onChange({ ...b, title: e.target.value })} />
            </FormRow>
          </div>
          <InlineTextField label="Note" value={b.text} rows={3} links={links} placeholder="e.g. Carry a jacket. Mornings at the top are cold from November to January." onChange={(text) => onChange({ ...b, text })} />
        </>
      );
    case "place":
      return (
        <>
          <FormRow label="Place name" htmlFor={id("name")} required>
            <Input id={id("name")} value={b.name} maxLength={120} placeholder="e.g. Nandi Hills" className="font-semibold" onChange={(e) => onChange({ ...b, name: e.target.value })} />
          </FormRow>
          <FormRow label="Photo" htmlFor={id("image")}>
            <ImagePicker id={id("image")} value={b.image} onChange={(image) => onChange({ ...b, image })} folder="blog" />
          </FormRow>
          <FormRow label="What to see and do" htmlFor={id("text")}>
            <InlineTextField id={id("text")} value={b.text} rows={4} links={links} placeholder="The views, the walks, the food, and anything a group should know before going"
              onChange={(text) => onChange({ ...b, text })} />
          </FormRow>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FormRow label="From Bangalore" htmlFor={id("distance")}>
              <Input id={id("distance")} value={b.distance} maxLength={80} placeholder="e.g. 61 km, about 2 hours" onChange={(e) => onChange({ ...b, distance: e.target.value })} />
            </FormRow>
            <FormRow label="Time to spend" htmlFor={id("time")}>
              <Input id={id("time")} value={b.time} maxLength={80} placeholder="e.g. Half a day" onChange={(e) => onChange({ ...b, time: e.target.value })} />
            </FormRow>
            <FormRow label="Best time to go" htmlFor={id("best")}>
              <Input id={id("best")} value={b.best} maxLength={80} placeholder="e.g. October to February" onChange={(e) => onChange({ ...b, best: e.target.value })} />
            </FormRow>
          </div>
          <Checkbox checked={b.book} onCheckedChange={(book) => onChange({ ...b, book })} label="Show a Book a trip link"
            description={`Opens the booking form with ${b.name.trim() || "this place"} filled in.`} />
        </>
      );
    case "vehicles":
      return <VehicleFields block={b} onChange={onChange} categories={categories} vehicles={vehicles} />;
    case "booking":
      return (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormRow label="Place" htmlFor={id("to")} help="Filled in on the booking form. Leave it empty for local trips.">
              <Input id={id("to")} value={b.to} maxLength={120} placeholder="e.g. Nandi Hills" onChange={(e) => onChange({ ...b, to: e.target.value })} />
            </FormRow>
            <FormRow label="Trip type" htmlFor={id("trip")}>
              <Select id={id("trip")} value={b.trip} onValueChange={(trip) => onChange({ ...b, trip: trip as BookableTrip })} options={BOOKABLE_TRIPS.map((t) => ({ value: t, label: TRIP_LABELS[t] }))} />
            </FormRow>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormRow label="Title (optional)" htmlFor={id("title")}>
              <Input id={id("title")} value={b.title} maxLength={120} placeholder={bookingTitle({ ...b, title: "" })} onChange={(e) => onChange({ ...b, title: e.target.value })} />
            </FormRow>
            <FormRow label="Text (optional)" htmlFor={id("text")}>
              <Input id={id("text")} value={b.text} maxLength={500} placeholder={BOOKING_TEXT} onChange={(e) => onChange({ ...b, text: e.target.value })} />
            </FormRow>
          </div>
        </>
      );
  }
}

const SHOW = [
  { show: "categories", label: "Vehicle types", text: "Cards as on the home page: photo, seats, lowest fares and seating choices." },
  { show: "models", label: "Single vehicles", text: "Cards as on the fleet pages: one per vehicle, with the fare per km." },
] as const;

function VehicleFields({ block: b, onChange, categories, vehicles }: {
  block: BlockOf<"vehicles">; onChange: (b: Block) => void; categories: CategoryOption[]; vehicles: VehicleOption[];
}) {
  const byType = b.show === "categories";
  const picked = byType ? b.categories : b.models;
  const pick = (list: string[]) => onChange(byType ? { ...b, categories: list } : { ...b, models: list });
  const toggle = (slug: string) => pick(picked.includes(slug) ? picked.filter((s) => s !== slug) : [...picked, slug]);
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SHOW.map((o) => {
          const on = b.show === o.show;
          return (
            <button key={o.show} type="button" aria-pressed={on} onClick={() => onChange({ ...b, show: o.show })}
              className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500" : "border-line bg-white hover:border-brand-300")}>
              <span className="block text-sm font-semibold text-ink">{o.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.text}</span>
            </button>
          );
        })}
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-ink/75">
            {picked.length ? `${picked.length} picked` : byType ? "None picked, so every vehicle type shows" : "None picked, so every vehicle shows"}
          </span>
          {picked.length > 0 && <button type="button" className="text-xs font-semibold text-muted hover:text-ink" onClick={() => pick([])}>Clear</button>}
        </div>
        {byType ? (
          <Chips label="Vehicle types to show" items={categories.map((c) => ({ value: c.slug, label: c.name }))} picked={picked} onToggle={toggle} />
        ) : (
          <div className="space-y-3">
            {categories.map((c) => {
              const items = vehicles.filter((v) => v.category === c.slug).map((v) => ({ value: v.slug, label: v.name }));
              return items.length ? (
                <div key={c.slug}>
                  <p className="mb-1.5 text-xs font-medium text-muted">{c.name}</p>
                  <Chips label={`${c.name} vehicles to show`} items={items} picked={picked} onToggle={toggle} />
                </div>
              ) : null;
            })}
          </div>
        )}
      </div>
      <Checkbox checked={b.fares} onCheckedChange={(fares) => onChange({ ...b, fares })} label="Add the fare table"
        description="Per-km rates, driver allowance and local packages for the vehicles above, under the cards." />
    </>
  );
}

function Chips({ label, items, picked, onToggle }: { label: string; items: { value: string; label: string }[]; picked: string[]; onToggle: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((o) => {
        const on = picked.includes(o.value);
        return (
          <button key={o.value} type="button" aria-pressed={on} onClick={() => onToggle(o.value)}
            className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white text-ink/75 hover:border-brand-300")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
