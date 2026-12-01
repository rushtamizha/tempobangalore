"use client";

import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  BetweenHorizontalEnd, BetweenVerticalEnd, Bold, ImagePlus, Italic, Link2, List, ListOrdered,
  MousePointerClick, Redo2, Table2, TextQuote, Trash2, Undo2, Unlink,
} from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ImagePicker } from "./image-picker";
import { FormRow } from "./ui";

export interface LinkOption { href: string; label: string }

/** "/book" and "https://…" stay as typed; "example.com" gets https://; "book" becomes "/book". */
function normalizeHref(raw: string) {
  const v = raw.trim();
  if (!v) return "";
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)) return `https://${v}`;
  return `/${v}`;
}

/**
 * Add a block (image, button) on its own line: it replaces an empty line, otherwise it goes after the
 * block the cursor is in. Lists and tables count as one block, so nothing lands inside them.
 */
function insertBlock(editor: Editor, node: Record<string, unknown>) {
  const { $from, to } = editor.state.selection;
  const emptyLine = $from.depth === 1 && $from.parent.isTextblock && $from.parent.content.size === 0;
  const at = emptyLine ? { from: $from.before(1), to: $from.after(1) } : $from.depth >= 1 ? $from.after(1) : to;
  editor.chain().focus().insertContentAt(at, node).run();
}

/**
 * Visual editor for blog posts: headings, paragraphs, lists, quotes, links, images, tables and a
 * "Book button". It saves plain HTML, which the server sanitizes, so posts stay portable.
 */
export function RichTextEditor({ id, value, onChange, links = [], invalid, describedBy, compact, hint = "Start each main part with a Heading. Use Subheading to split a part further." }: {
  id?: string; value: string; onChange: (html: string) => void; links?: LinkOption[]; invalid?: boolean; describedBy?: string;
  /** Shorter writing area, for text blocks inside a page. */
  compact?: boolean;
  hint?: string;
}) {
  const [dialog, setDialog] = useState<"link" | "image" | "button" | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        link: { openOnClick: false, autolink: false, defaultProtocol: "https", HTMLAttributes: { target: null, rel: null, class: null } },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: "Start writing. Use H2 and H3 for headings." }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "prose-tib",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Post content",
        ...(id ? { id } : {}),
        ...(invalid ? { "aria-invalid": "true" } : {}),
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const inList = e.isActive("bulletList") || e.isActive("orderedList");
      return {
        p: e.isActive("paragraph") && !inList && !e.isActive("blockquote") && !e.isActive("table"),
        h2: e.isActive("heading", { level: 2 }),
        h3: e.isActive("heading", { level: 3 }),
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        ul: e.isActive("bulletList"),
        ol: e.isActive("orderedList"),
        quote: e.isActive("blockquote"),
        link: e.isActive("link"),
        image: e.isActive("image"),
        table: e.isActive("table"),
        undo: e.can().undo(),
        redo: e.can().redo(),
        words: e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ").split(/\s+/).filter(Boolean).length,
      };
    },
  });

  const run = (fn: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => editor && fn(editor.chain().focus()).run();

  return (
    <div className={cn("rte overflow-clip rounded-2xl border bg-white transition-colors focus-within:border-brand-400", compact && "rte-compact", invalid ? "border-red-300" : "border-line")}>
      <div role="toolbar" aria-label="Formatting" className="sticky top-16 z-20 flex flex-wrap items-center gap-0.5 border-b border-line/80 bg-white/95 p-1.5 backdrop-blur">
        {/* Plain words instead of H2/H3: Heading is an <h2>, Subheading an <h3>. */}
        <div role="group" aria-label="Text style" className="mr-1 flex rounded-lg bg-surface p-0.5">
          <StyleButton active={s?.p} title="Normal text for paragraphs" onClick={() => run((c) => c.setParagraph())}>Text</StyleButton>
          <StyleButton active={s?.h2} title="Heading for a main part of the page" onClick={() => run((c) => c.setHeading({ level: 2 }))}>Heading</StyleButton>
          <StyleButton active={s?.h3} title="Smaller heading inside a part" onClick={() => run((c) => c.setHeading({ level: 3 }))}>Subheading</StyleButton>
        </div>
        <Tool label="Bold" active={s?.bold} onClick={() => run((c) => c.toggleBold())}><Bold /></Tool>
        <Tool label="Italic" active={s?.italic} onClick={() => run((c) => c.toggleItalic())}><Italic /></Tool>
        <Sep />
        <Tool label="Bullet list" active={s?.ul} onClick={() => run((c) => c.toggleBulletList())}><List /></Tool>
        <Tool label="Numbered list" active={s?.ol} onClick={() => run((c) => c.toggleOrderedList())}><ListOrdered /></Tool>
        <Tool label="Quote" active={s?.quote} onClick={() => run((c) => c.toggleBlockquote())}><TextQuote /></Tool>
        <Sep />
        <Tool label={s?.link ? "Edit link" : "Add link"} active={s?.link} onClick={() => setDialog("link")}><Link2 /></Tool>
        {s?.link && <Tool label="Remove link" onClick={() => run((c) => c.extendMarkRange("link").unsetLink())}><Unlink /></Tool>}
        <Tool label={s?.image ? "Edit image" : "Add image"} active={s?.image} onClick={() => setDialog("image")}><ImagePlus /></Tool>
        <Tool label="Add table" disabled={!s || s.table} onClick={() => run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))}><Table2 /></Tool>
        <TextTool onClick={() => setDialog("button")}><MousePointerClick /> Book button</TextTool>
        <span className="ml-auto flex">
          <Tool label="Undo" disabled={!s?.undo} onClick={() => run((c) => c.undo())}><Undo2 /></Tool>
          <Tool label="Redo" disabled={!s?.redo} onClick={() => run((c) => c.redo())}><Redo2 /></Tool>
        </span>
        {s?.table && (
          <div className="mt-1 flex w-full flex-wrap items-center gap-0.5 border-t border-line/70 pt-1">
            <span className="px-2 text-xs font-medium text-muted">Table</span>
            <TextTool onClick={() => run((c) => c.addRowAfter())}><BetweenHorizontalEnd /> Add row</TextTool>
            <TextTool onClick={() => run((c) => c.addColumnAfter())}><BetweenVerticalEnd /> Add column</TextTool>
            <TextTool danger onClick={() => run((c) => c.deleteRow())}>Delete row</TextTool>
            <TextTool danger onClick={() => run((c) => c.deleteColumn())}>Delete column</TextTool>
            <TextTool danger onClick={() => run((c) => c.deleteTable())}><Trash2 /> Delete table</TextTool>
          </div>
        )}
      </div>

      {editor ? <EditorContent editor={editor} /> : <div className="min-h-[22rem] animate-pulse bg-surface/40" aria-hidden />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-4 py-2 text-xs text-muted">
        <span>{hint}</span>
        {s && <span className="tabular-nums">{s.words.toLocaleString("en-IN")} words · {Math.max(1, Math.round(s.words / 200))} min read</span>}
      </div>

      {editor && (
        <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
          {dialog === "link" && (
            <DialogContent side="bottom" title={s?.link ? "Edit link" : "Add a link"}>
              <LinkForm editor={editor} links={links} onDone={() => setDialog(null)} />
            </DialogContent>
          )}
          {dialog === "image" && (
            <DialogContent side="bottom" title={s?.image ? "Edit image" : "Add an image"}>
              <ImageForm editor={editor} onDone={() => setDialog(null)} />
            </DialogContent>
          )}
          {dialog === "button" && (
            <DialogContent side="bottom" title="Add a Book button" description="A button on its own line, linking to the booking page.">
              <ButtonForm editor={editor} links={links} onDone={() => setDialog(null)} />
            </DialogContent>
          )}
        </Dialog>
      )}
    </div>
  );
}

function Tool({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-lg text-ink/70 sm:size-9 transition-colors hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4",
        active && "bg-brand-50 text-brand-700 hover:bg-brand-100 hover:text-brand-700",
      )}
    >
      {children}
    </button>
  );
}

function TextTool({ onClick, children, danger }: { onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium sm:h-9 transition-colors [&_svg]:size-4",
        danger ? "text-red-600 hover:bg-red-50" : "text-ink/75 hover:bg-surface hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px bg-line" aria-hidden />;

function StyleButton({ active, title, onClick, children }: { active?: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={Boolean(active)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "h-8 rounded-md px-2.5 text-[13px] font-medium transition-colors",
        active ? "bg-white text-brand-700 ring-1 ring-line" : "text-ink/70 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Dialog forms render in a portal but React still bubbles their submit to the post form, so stop it here. */
const stop = (e: FormEvent) => { e.preventDefault(); e.stopPropagation(); };

function LinkSuggestions({ id, links }: { id: string; links: LinkOption[] }) {
  return <datalist id={id}>{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>;
}

function LinkForm({ editor, links, onDone }: { editor: Editor; links: LinkOption[]; onDone: () => void }) {
  const existing = (editor.getAttributes("link").href as string | undefined) ?? "";
  const needsText = editor.state.selection.empty && !existing;
  const [href, setHref] = useState(existing);
  const [text, setText] = useState("");
  const listId = useId();

  const submit = (e: FormEvent) => {
    stop(e);
    const url = normalizeHref(href);
    const chain = editor.chain().focus();
    if (!url) chain.extendMarkRange("link").unsetLink().run();
    else if (needsText) chain.insertContent({ type: "text", text: text.trim() || url, marks: [{ type: "link", attrs: { href: url } }] }).unsetMark("link").run();
    else chain.extendMarkRange("link").setLink({ href: url }).run();
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormRow label="Link to" htmlFor="rte-link-href" help="Pick a page on this site or paste a full web address.">
        <Input id="rte-link-href" list={listId} value={href} onChange={(e) => setHref(e.target.value)} placeholder="/book or https://…" autoFocus autoComplete="off" />
        <LinkSuggestions id={listId} links={links} />
      </FormRow>
      {needsText && (
        <FormRow label="Link text" htmlFor="rte-link-text" help="Tip: select words in the post first to turn them into a link.">
          <Input id="rte-link-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Words people click" />
        </FormRow>
      )}
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button type="submit">{existing ? "Update link" : "Add link"}</Button>
        {existing && <Button type="button" variant="danger-soft" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); onDone(); }}>Remove link</Button>}
      </div>
    </form>
  );
}

function ImageForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const editing = editor.isActive("image");
  const current = editing ? (editor.getAttributes("image") as { src?: string; alt?: string }) : {};
  const [src, setSrc] = useState(current.src ?? "");
  const [alt, setAlt] = useState(current.alt ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    stop(e);
    if (!src.trim()) return setError("Upload an image or paste its link.");
    if (!alt.trim()) return setError("Describe the image in a few words. Google and screen readers use this text.");
    const attrs = { src: src.trim(), alt: alt.trim() };
    if (editing) editor.chain().focus().updateAttributes("image", attrs).run();
    else insertBlock(editor, { type: "image", attrs });
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormRow label="Image" htmlFor="rte-image-src" help="JPG, PNG, WebP or AVIF. Landscape photos at least 1200 px wide look best.">
        <ImagePicker id="rte-image-src" value={src} onChange={(v) => { setSrc(v); setError(null); }} folder="blog" />
      </FormRow>
      <FormRow label="Alt text" htmlFor="rte-image-alt" help="What the photo shows, e.g. “13 seater Tempo Traveller at Mysore Palace”.">
        <Input id="rte-image-alt" value={alt} onChange={(e) => { setAlt(e.target.value); setError(null); }} maxLength={160} />
      </FormRow>
      {error && <p className="text-sm font-medium text-red-600" role="alert">{error}</p>}
      <Button type="submit">{editing ? "Update image" : "Add image"}</Button>
    </form>
  );
}

function ButtonForm({ editor, links, onDone }: { editor: Editor; links: LinkOption[]; onDone: () => void }) {
  const [label, setLabel] = useState("Check fares and book");
  const [href, setHref] = useState("/book");
  const listId = useId();

  const submit = (e: FormEvent) => {
    stop(e);
    insertBlock(editor, {
      type: "paragraph",
      content: [{ type: "text", text: label.trim() || "Book now", marks: [{ type: "link", attrs: { href: normalizeHref(href) || "/book", class: "cta-button" } }] }],
    });
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormRow label="Button text" htmlFor="rte-btn-label">
        <Input id="rte-btn-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} autoFocus />
      </FormRow>
      <FormRow label="Opens" htmlFor="rte-btn-href" help="/book opens the booking form. You can also link a vehicle or service page.">
        <Input id="rte-btn-href" list={listId} value={href} onChange={(e) => setHref(e.target.value)} autoComplete="off" />
        <LinkSuggestions id={listId} links={links} />
      </FormRow>
      <div className="rounded-xl bg-surface p-4">
        <p className="mb-2 text-xs font-medium text-muted">Preview</p>
        <span className="prose-tib"><a className="cta-button" href="#" onClick={(e) => e.preventDefault()}>{label.trim() || "Book now"}</a></span>
      </div>
      <Button type="submit">Add button</Button>
    </form>
  );
}
