"use client";

import { Bold, Italic, Link2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { normalizeHref } from "@/modules/cms/blog-blocks";
import { FormRow } from "./ui";

/** A page the internal-link picker offers: its address and the name shown in the list. */
export interface LinkOption { href: string; label: string }

/**
 * Text box for post text with Bold, Italic and Link buttons. They wrap the selected words in the markup the
 * site understands, **bold**, *italic* and [words](/page), so no HTML is ever stored. Ctrl or ⌘ with B or I
 * works too.
 */
export function InlineTextField({ id, value, onChange, rows = 4, placeholder, label, links = [], invalid }: {
  id?: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; label?: string; links?: LinkOption[]; invalid?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [link, setLink] = useState<{ start: number; end: number; text: string } | null>(null);

  const replace = (start: number, end: number, text: string, select: [number, number]) => {
    onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(start + select[0], start + select[1]);
    });
  };
  const wrap = (mark: string, fallback: string) => {
    const f = ref.current;
    if (!f) return;
    const { selectionStart: start, selectionEnd: end } = f;
    const words = value.slice(start, end) || fallback;
    replace(start, end, `${mark}${words}${mark}`, [mark.length, mark.length + words.length]);
  };
  const openLink = () => {
    const f = ref.current;
    if (!f) return;
    setLink({ start: f.selectionStart, end: f.selectionEnd, text: value.slice(f.selectionStart, f.selectionEnd) });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "b" || k === "i") {
      e.preventDefault();
      wrap(k === "b" ? "**" : "*", k === "b" ? "bold words" : "italic words");
    }
  };

  return (
    <div className={cn("min-w-0 overflow-hidden rounded-[var(--ctl-r)] border bg-white transition-colors focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100",
      invalid ? "border-red-400" : "border-line hover:border-brand-300")}>
      <div className="flex items-center gap-0.5 border-b border-line bg-surface/50 px-1 py-1">
        <Tool label="Bold (Ctrl B)" onClick={() => wrap("**", "bold words")}><Bold /></Tool>
        <Tool label="Italic (Ctrl I)" onClick={() => wrap("*", "italic words")}><Italic /></Tool>
        <Tool label="Add a link" onClick={openLink} wide><Link2 /> Link</Tool>
      </div>
      <textarea
        ref={ref}
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        className="block w-full resize-y bg-transparent px-3.5 py-3 text-[length:var(--ctl-fs)] text-ink outline-none placeholder:text-muted/70"
      />
      <Dialog open={link !== null} onOpenChange={(o) => !o && setLink(null)}>
        {link && (
          <DialogContent side="bottom" title="Add a link" description="The words become a link in the post.">
            <LinkForm links={links} initialText={link.text} onDone={(text, href) => {
              setLink(null);
              // With no words selected the link goes in at the cursor, so keep a space before it.
              const gap = link.start === link.end && /\S$/.test(value.slice(0, link.start)) ? " " : "";
              const md = `${gap}[${text}](${href})`;
              replace(link.start, link.end, md, [md.length, md.length]);
            }} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function Tool({ label, onClick, wide, children }: { label: string; onClick: () => void; wide?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} onMouseDown={(e) => e.preventDefault()}
      className={cn("inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-ink/70 transition-colors hover:bg-white hover:text-ink [&_svg]:size-4",
        wide ? "px-2.5" : "w-8")}>
      {children}
    </button>
  );
}

/** Dialog forms render in a portal, but React still bubbles their submit to the post form, so stop it here. */
function LinkForm({ links, initialText, onDone }: { links: LinkOption[]; initialText: string; onDone: (text: string, href: string) => void }) {
  const [text, setText] = useState(initialText.replace(/[[\]\n]/g, " ").trim());
  const [href, setHref] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const url = normalizeHref(href);
    if (!url) return setError("Pick a page or paste a web address.");
    onDone(text.replace(/[[\]\n]/g, " ").trim() || url, url.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20"));
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <FormRow label="Link to" htmlFor="inline-link-href" help="Pick a page on this site or paste a full web address." error={error ?? undefined}>
        <Input id="inline-link-href" list={listId} value={href} onChange={(e) => { setHref(e.target.value); setError(null); }} placeholder="/book or https://…" autoFocus autoComplete="off" />
        <datalist id={listId}>{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>
      </FormRow>
      <FormRow label="Words people click" htmlFor="inline-link-text" help="Select words in the text before tapping Link to use them here.">
        <Input id="inline-link-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 12 seater Tempo Traveller" />
      </FormRow>
      <Button type="submit">Add link</Button>
    </form>
  );
}
