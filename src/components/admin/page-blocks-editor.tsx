"use client";

import {
  ArrowDown, ArrowUp, Heading2, ImageIcon, LayoutGrid, Lightbulb, List, ListOrdered, MousePointerClick, Pilcrow, Plus, Quote, RefreshCw,
  Table2, Trash2, type LucideIcon,
} from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { PAGE_ICON } from "@/components/info/page-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { plainText, type Block } from "@/modules/cms/blog-blocks";
import {
  LIVE_PART_KEYS, LIVE_PARTS, NEW_PAGE_BLOCK, PAGE_ICON_LABELS, PAGE_ICONS, type EditablePageBlockType, type LivePart, type PageBlock,
  type PageBlockOf, type PageIcon,
} from "@/modules/content/page-blocks";
import { useConfirm } from "./confirm";
import { InlineTextField, type LinkOption } from "./inline-text-field";
import { BlockFields } from "./post-blocks-editor";
import { FormRow } from "./ui";

/** A block plus a key that stays the same while the block moves up and down. */
export type EditorPageBlock = PageBlock & { key: number };

interface Kind { type: EditablePageBlockType; label: string; icon: LucideIcon; text: string }

/** In the order of the add bar: writing first, then the boxes, then the parts that fill in by themselves. */
const KINDS: Kind[] = [
  { type: "heading", label: "Heading", icon: Heading2, text: "Starts a new part of the page. The parts are listed beside the page under On this page." },
  { type: "paragraph", label: "Paragraph", icon: Pilcrow, text: "Text with bold, italic and links." },
  { type: "list", label: "List", icon: List, text: "Bullet points, or numbered points." },
  { type: "steps", label: "Steps", icon: ListOrdered, text: "Numbered boxes side by side, such as how to cancel or when you pay." },
  { type: "points", label: "Points with icons", icon: LayoutGrid, text: "Short points with an icon each, across the page, as What you can expect on About Us." },
  { type: "table", label: "Table", icon: Table2, text: "Rows and columns, such as what we collect and why." },
  { type: "image", label: "Photo", icon: ImageIcon, text: "A photo with a short description and an optional caption." },
  { type: "button", label: "Button", icon: MousePointerClick, text: "A button that opens a page on this site or another site." },
  { type: "note", label: "Note", icon: Lightbulb, text: "A tip, a good-to-know or an important point, in a coloured box." },
  { type: "quote", label: "Quote", icon: Quote, text: "Someone's words with their name, exactly as they said or wrote them." },
  { type: "live", label: "From your settings", icon: RefreshCw, text: "Fills in by itself from the fleet, the prices or Settings: fares, rates, the cancellation timeline, reviews or your office." },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.type, k])) as Record<EditablePageBlockType, Kind>;
const kindOf = (b: PageBlock) => KIND[b.type as EditablePageBlockType] ?? KIND.paragraph;

/** Enter in a one-line box would save the whole page. Keep it in the box, but let pop-ups such as Add a link send theirs. */
const keepEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.currentTarget.contains(e.target)) e.preventDefault();
};

const isNew = (b: EditorPageBlock) => {
  const copy: Partial<EditorPageBlock> = { ...b };
  delete copy.key;
  const fresh = KIND[b.type as EditablePageBlockType] ? NEW_PAGE_BLOCK[b.type as EditablePageBlockType]() : null;
  return JSON.stringify(copy) === JSON.stringify(fresh);
};

/**
 * The page's content as a list of blocks, as in the blog post editor. Each block has its own fields, can move up and
 * down, and can have a new block added below it. Changes are held by the page form and saved with the page.
 */
export function PageBlocksEditor({ blocks, onChange, newKey, links, error, errorIndex }: {
  blocks: EditorPageBlock[];
  onChange: (blocks: EditorPageBlock[]) => void;
  newKey: () => number;
  links: LinkOption[];
  error?: string;
  errorIndex?: number | null;
}) {
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const ask = useConfirm();
  const linksId = useId();

  const setAt = (i: number, b: PageBlock) => onChange(blocks.map((x, j) => (j === i ? { ...b, key: x.key } : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const add = (type: EditablePageBlockType, at = blocks.length) => {
    const next = [...blocks];
    next.splice(at, 0, { ...NEW_PAGE_BLOCK[type](), key: newKey() });
    onChange(next);
    setInsertAt(null);
    // Bring the new block into view and put the cursor in its first box.
    requestAnimationFrame(() => {
      const el = document.getElementById(`page-block-${at}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("input:not([type=file]):not([type=hidden]), textarea")?.focus({ preventScroll: true });
    });
  };
  const remove = async (i: number) => {
    const b = blocks[i]!;
    const label = kindOf(b).label.toLowerCase();
    if (!isNew(b) && !(await ask({ title: `Remove this ${label} block?`, description: "It leaves the page when you save.", confirmLabel: "Remove block", danger: true }))) return;
    onChange(blocks.filter((_, j) => j !== i));
  };

  return (
    <div className="space-y-3">
      <datalist id={linksId}>{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>

      {blocks.length === 0 && (
        <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          No blocks yet. Start with a heading and a paragraph.
        </p>
      )}

      <ol className="space-y-3">
        {blocks.map((b, i) => {
          const kind = kindOf(b);
          const sub = summary(b);
          return (
            <li key={b.key} id={`page-block-${i}`} tabIndex={-1} onKeyDown={keepEnter}
              className={cn("min-w-0 scroll-mt-24 rounded-2xl border bg-white outline-none transition-shadow", errorIndex === i ? "border-red-300 ring-4 ring-red-50" : "border-line")}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-3 sm:pl-4">
                <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                  <span className="w-5 shrink-0 text-xs font-medium text-muted tabular-nums">{i + 1}</span>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", b.type === "live" ? "bg-emerald-50 text-emerald-600" : "bg-brand-50 text-brand-600")}>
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
                <Fields block={b} onChange={(next) => setAt(i, next)} idBase={`page-block-${i}`} links={links} linksId={linksId} />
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
              <k.icon className="size-4 shrink-0 text-ink/50" aria-hidden />
              <span className="truncate">{k.label}</span>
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

/** One line under the block's name, so a long page is easy to scan. */
function summary(b: PageBlock) {
  const cut = (s: string) => (s.length > 70 ? `${s.slice(0, 70)}…` : s);
  const count = (n: number, word: string) => (n ? `${n} ${word}${n > 1 ? "s" : ""}` : "");
  switch (b.type) {
    case "heading": return b.level === 3 ? `Small heading${b.text ? `: ${cut(b.text)}` : ""}` : cut(b.text);
    case "paragraph": case "quote": return cut(plainText(b.text));
    case "list": return count(b.items.filter((x) => x.trim()).length, "point");
    case "table": return cut(b.caption) || count(b.rows.length, "row");
    case "image": return cut(b.alt || b.caption);
    case "button": return b.label;
    case "note": return cut(b.title || plainText(b.text));
    case "steps": return cut(b.items.map((s) => s.title).filter(Boolean).join(", ")) || count(b.items.length, "step");
    case "points": return cut(b.title) || count(b.items.length, "point");
    case "live": return `${LIVE_PARTS[b.part].label}${b.title ? `: ${cut(b.title)}` : ""}`;
    default: return "";
  }
}

function Fields({ block: b, onChange, idBase, links, linksId }: {
  block: PageBlock; onChange: (b: PageBlock) => void; idBase: string; links: LinkOption[]; linksId: string;
}) {
  const id = (name: string) => `${idBase}-${name}`;
  switch (b.type) {
    case "heading":
      return (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select aria-label="Heading size" value={String(b.level)} onValueChange={(v) => onChange({ ...b, level: v === "3" ? 3 : 2 })} className="sm:w-48"
            options={[{ value: "2", label: "Heading", hint: "Starts a new part of the page" }, { value: "3", label: "Small heading", hint: "Splits a part further" }]} />
          <Input id={id("text")} aria-label="Heading text" value={b.text} maxLength={200} placeholder="e.g. How to cancel" className="font-semibold"
            onChange={(e) => onChange({ ...b, text: e.target.value })} />
        </div>
      );
    case "steps":
      return <StepsFields block={b} onChange={onChange} id={id} links={links} />;
    case "points":
      return <PointsFields block={b} onChange={onChange} id={id} links={links} />;
    case "live":
      return <LiveFields block={b} onChange={onChange} id={id} />;
    case "place": case "vehicles": case "booking":
      return <p className="text-sm text-muted">This block only shows in blog posts. Remove it, or move its text into a paragraph.</p>;
    default:
      return <BlockFields block={b as Block} onChange={(next) => onChange(next as PageBlock)} idBase={idBase} categories={[]} vehicles={[]} links={links} linksId={linksId} />;
  }
}

/** Move, remove and add for the steps and points inside a block. */
function useItems<T>(items: T[], set: (items: T[]) => void) {
  return {
    update: (i: number, patch: Partial<T>) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x))),
    move: (i: number, d: -1 | 1) => {
      const j = i + d;
      if (j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j]!, next[i]!];
      set(next);
    },
    remove: (i: number) => set(items.filter((_, j) => j !== i)),
  };
}

function ItemHeader({ title, index, count, onMove, onRemove, removeLabel }: {
  title: string; index: number; count: number; onMove: (d: -1 | 1) => void; onRemove: () => void; removeLabel: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-muted">{title}</span>
      <div className="flex items-center">
        <RowButton label="Move up" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp /></RowButton>
        <RowButton label="Move down" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown /></RowButton>
        <RowButton danger label={removeLabel} onClick={onRemove}><Trash2 /></RowButton>
      </div>
    </div>
  );
}

function StepsFields({ block: b, onChange, id, links }: {
  block: PageBlockOf<"steps">; onChange: (b: PageBlock) => void; id: (name: string) => string; links: LinkOption[];
}) {
  const items = useItems(b.items, (next) => onChange({ ...b, items: next }));
  return (
    <div className="space-y-3">
      {b.items.map((s, i) => (
        <div key={i} className="rounded-xl border border-line bg-surface/40 p-3">
          <ItemHeader title={`Step ${i + 1}`} index={i} count={b.items.length} onMove={(d) => items.move(i, d)} onRemove={() => items.remove(i)} removeLabel="Remove step" />
          <div className="space-y-3">
            <FormRow label="Title" htmlFor={id(`step-${i}`)}>
              <Input id={id(`step-${i}`)} value={s.title} maxLength={120} placeholder="e.g. Find your booking reference" onChange={(e) => items.update(i, { title: e.target.value })} />
            </FormRow>
            <FormRow label="Text">
              <InlineTextField label={`Step ${i + 1} text`} value={s.text} rows={2} links={links} placeholder="One or two short sentences" onChange={(text) => items.update(i, { text })} />
            </FormRow>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="bg-white" disabled={b.items.length >= 8}
        onClick={() => onChange({ ...b, items: [...b.items, { title: "", text: "" }] })}>
        <Plus aria-hidden /> Add step
      </Button>
    </div>
  );
}

const ICON_OPTIONS = PAGE_ICONS.map((icon) => {
  const Icon = PAGE_ICON[icon];
  return { value: icon, label: <span className="flex items-center gap-2"><Icon className="size-4 text-brand-600" aria-hidden />{PAGE_ICON_LABELS[icon]}</span> };
});

/** The icon list for key facts and points. */
export function IconSelect({ id, value, onChange }: { id?: string; value: PageIcon; onChange: (icon: PageIcon) => void }) {
  return <Select id={id} aria-label="Icon" value={value} onValueChange={(v) => onChange(v as PageIcon)} options={ICON_OPTIONS} />;
}

function PointsFields({ block: b, onChange, id, links }: {
  block: PageBlockOf<"points">; onChange: (b: PageBlock) => void; id: (name: string) => string; links: LinkOption[];
}) {
  const items = useItems(b.items, (next) => onChange({ ...b, items: next }));
  return (
    <>
      <HeadingFields block={b} onChange={(patch) => onChange({ ...b, ...patch })} id={id} />
      <div className="space-y-3">
        {b.items.map((p, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface/40 p-3">
            <ItemHeader title={`Point ${i + 1}`} index={i} count={b.items.length} onMove={(d) => items.move(i, d)} onRemove={() => items.remove(i)} removeLabel="Remove point" />
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <FormRow label="Icon" htmlFor={id(`point-${i}-icon`)}>
                  <IconSelect id={id(`point-${i}-icon`)} value={p.icon} onChange={(icon) => items.update(i, { icon })} />
                </FormRow>
                <FormRow label="Title" htmlFor={id(`point-${i}`)}>
                  <Input id={id(`point-${i}`)} value={p.title} maxLength={120} placeholder="e.g. You ask first and pay later" onChange={(e) => items.update(i, { title: e.target.value })} />
                </FormRow>
              </div>
              <FormRow label="Text">
                <InlineTextField label={`Point ${i + 1} text`} value={p.text} rows={2} links={links} placeholder="One or two short sentences" onChange={(text) => items.update(i, { text })} />
              </FormRow>
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="bg-white" disabled={b.items.length >= 12}
          onClick={() => onChange({ ...b, items: [...b.items, { icon: "route", title: "", text: "" }] })}>
          <Plus aria-hidden /> Add point
        </Button>
      </div>
    </>
  );
}

/** The small line, title and text above a full-width part. */
function HeadingFields({ block, onChange, id }: {
  block: { eyebrow: string; title: string; text: string }; onChange: (patch: Partial<{ eyebrow: string; title: string; text: string }>) => void; id: (name: string) => string;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
      <FormRow label="Small line (optional)" htmlFor={id("eyebrow")}>
        <Input id={id("eyebrow")} value={block.eyebrow} maxLength={40} placeholder="e.g. Office" onChange={(e) => onChange({ eyebrow: e.target.value })} />
      </FormRow>
      <FormRow label="Title (optional)" htmlFor={id("title")} help="Leave it empty and the part shows without a title.">
        <Input id={id("title")} value={block.title} maxLength={120} placeholder="e.g. Where to find us" onChange={(e) => onChange({ title: e.target.value })} />
      </FormRow>
      <FormRow label="Text under the title (optional)" htmlFor={id("text")} wide>
        <Input id={id("text")} value={block.text} maxLength={300} onChange={(e) => onChange({ text: e.target.value })} />
      </FormRow>
    </div>
  );
}

const PART_OPTIONS = LIVE_PART_KEYS.map((part) => ({ value: part, label: LIVE_PARTS[part].label, hint: LIVE_PARTS[part].wide ? "Across the full page" : "Inside a part of the page" }));

function LiveFields({ block: b, onChange, id }: { block: PageBlockOf<"live">; onChange: (b: PageBlock) => void; id: (name: string) => string }) {
  const info = LIVE_PARTS[b.part];
  return (
    <>
      <FormRow label="What it shows" htmlFor={id("part")} help={info.text}>
        <Select id={id("part")} value={b.part} onValueChange={(part) => onChange({ ...b, part: part as LivePart })} options={PART_OPTIONS} />
      </FormRow>
      {info.heading && <HeadingFields block={b} onChange={(patch) => onChange({ ...b, ...patch })} id={id} />}
    </>
  );
}
