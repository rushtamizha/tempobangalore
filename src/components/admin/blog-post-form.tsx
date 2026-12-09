"use client";

import { ArrowDown, ArrowUp, ExternalLink, HelpCircle, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Alert, Badge } from "@/components/ui/misc";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn, formatDate, slugify } from "@/lib/utils";
import { saveBlogPost, type BlogPostInput } from "@/modules/admin/blog-actions";
import { blocksToHtml, cleanBlocks, wordCount, type Block, type VehicleNames } from "@/modules/cms/blog-blocks";
import { leadText, scoreSeo, SEO_TARGET } from "@/modules/cms/seo-score";
import { TagsInput } from "./fields";
import { ImagePicker } from "./image-picker";
import { InlineTextField, type LinkOption } from "./inline-text-field";
import { PostBlocksEditor, type CategoryOption, type EditorBlock, type VehicleOption } from "./post-blocks-editor";
import { PublishGate, SeoScorePanel, SeoScorePill } from "./seo-score";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "./ui";

type Faq = { question: string; answer: string; key: number };
/** `focus` is the main search phrase; `tags` holds any extra keywords. Saved together as tags = [focus, ...tags]. */
type Values = Omit<BlogPostInput, "faqs" | "blocks"> & { faqs: Faq[]; blocks: EditorBlock[]; focus: string };

export interface BlogPostMeta {
  previewUrl: string | null;
  publishedAt: string | null;
  siteName: string;
  justCreated: boolean;
  /** The post was written in the old editor and has just been turned into blocks. */
  converted: boolean;
}

/** Where to send the cursor when the server rejects a field. */
const FIELD_IDS: Record<string, string> = {
  title: "post-title", slug: "post-slug", intro: "post-summary", faqs: "post-faq-0", meta_title: "post-seo-title", meta_description: "post-description",
  tags: "post-focus", author_name: "post-author", hero_image_url: "post-thumbnail",
};

const toSlug = (s: string) => slugify(s).replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
const unkey = (b: EditorBlock): Block => {
  const copy: Partial<EditorBlock> = { ...b };
  delete copy.key;
  return copy as Block;
};

/** Single-screen editor for a blog post: the post, its blocks, FAQs, SEO and thumbnail, saved together. */
export function BlogPostForm({ id, initial, categories, vehicles, links, meta }: {
  id: string | null;
  initial: BlogPostInput;
  categories: CategoryOption[];
  vehicles: VehicleOption[];
  links: LinkOption[];
  meta: BlogPostMeta;
}) {
  const nextKey = useRef(0);
  const newKey = () => nextKey.current++;
  const toValues = (x: BlogPostInput): Values => ({
    ...x,
    faqs: x.faqs.map((f) => ({ ...f, key: newKey() })),
    blocks: (x.blocks as Block[]).map((b) => ({ ...b, key: newKey() })),
    focus: x.tags[0] ?? "",
    tags: x.tags.slice(1),
  });
  const [v, setV] = useState<Values>(() => toValues(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(strip(toValues(initial))));
  const [gate, setGate] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [badBlock, setBadBlock] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(
    meta.justCreated ? { ok: true, text: initial.status === "published" ? "Post published" : "Draft saved" } : null,
  );
  const { pending, start, replace, refresh } = useTransitionRouter();

  const dirty = JSON.stringify(strip(v)) !== saved;
  const live = initial.status === "published";

  // Drop ?created=1 so a reload doesn't repeat the message.
  useEffect(() => {
    if (meta.justCreated) window.history.replaceState(null, "", window.location.pathname);
  }, [meta.justCreated]);

  useUnsavedWarning(dirty);

  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }));
    setErrors((e) => (e[k as string] ? { ...e, [k]: "" } : e));
  };
  const setFaq = (i: number, patch: Partial<Faq>) => set("faqs", v.faqs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const moveFaq = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= v.faqs.length) return;
    const next = [...v.faqs];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set("faqs", next);
  };

  const save = (status: Values["status"]) => {
    const payload = strip({ ...v, status });
    start(async () => {
      const r = await saveBlogPost(id, payload);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setBadBlock(r.block ?? null);
        setMsg({ ok: false, text: r.error });
        const first = r.block !== undefined ? `post-block-${r.block}` : Object.keys(r.fieldErrors ?? {}).map((k) => FIELD_IDS[k]).find(Boolean);
        if (first) focusField(first);
        if (!id && r.id) replace(`/admin/blog/${r.id}`);
        return;
      }
      setV((p) => ({ ...p, status }));
      setSaved(JSON.stringify(payload));
      setErrors({});
      setBadBlock(null);
      setMsg({ ok: true, text: status === "published" ? (live ? "Changes are live" : "Post published") : live ? "Post moved to drafts" : "Draft saved" });
      if (!id) replace(`/admin/blog/${r.id}?created=1`);
      else refresh();
    });
  };

  // The SEO score reads the post the way the site will show it: the same HTML the save writes to `body`.
  const names = useMemo<VehicleNames>(() => ({
    categories: Object.fromEntries(categories.map((c) => [c.slug, c.name])),
    models: Object.fromEntries(vehicles.map((m) => [m.slug, m.name])),
  }), [categories, vehicles]);
  const clean = useMemo(() => cleanBlocks(v.blocks.map(unkey)), [v.blocks]);
  const html = useMemo(() => blocksToHtml(clean, names), [clean, names]);
  const words = useMemo(() => wordCount(clean), [clean]);

  const seoTitle = v.meta_title.trim() || v.title.trim() || "Post title";
  // Without a description of its own, Google is sent the summary, then the start of the post.
  const description = v.meta_description.trim() || v.intro.trim();
  const seo = useMemo(() => scoreSeo({
    keyword: v.focus, heading: v.title, seoTitle: v.meta_title.trim() || v.title, description: description || leadText(html), intro: v.intro,
    slug: v.slug, html, image: v.hero_image_url, faqs: v.faqs, minWords: 600,
  }), [v.focus, v.title, v.meta_title, description, v.intro, v.slug, html, v.hero_image_url, v.faqs]);
  const publish = () => (seo.score < SEO_TARGET ? setGate(true) : save("published"));

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(v.status); }} noValidate className="space-y-4 sm:space-y-6">
      {meta.converted && (
        <Alert tone="info">This post was written in the old editor and now opens as blocks. Check each block, then save to keep the new layout.</Alert>
      )}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Post" description="The title, web address and summary readers see first." bodyClassName="space-y-4">
            <FormRow label="Title" htmlFor="post-title" required error={errors.title} help="The heading at the top of the post. Start with the phrase people search for.">
              <Input
                id="post-title"
                value={v.title}
                maxLength={140}
                placeholder="e.g. Nandi Hills trip from Bangalore by Tempo Traveller"
                className="font-semibold"
                onChange={(e) => {
                  set("title", e.target.value);
                  if (!slugTouched) set("slug", toSlug(e.target.value));
                }}
              />
            </FormRow>
            <FormRow label="URL" htmlFor="post-slug" error={errors.slug}
              help={live ? "Changing the URL of a live post adds a redirect from the old one." : "Lowercase words joined by hyphens. Filled in from the title."}>
              <div className={cn("flex h-[var(--ctl-h)] items-stretch overflow-hidden rounded-[var(--ctl-r)] border bg-white transition-colors hover:border-brand-300 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100", errors.slug ? "border-red-400" : "border-line")}>
                <span className="flex shrink-0 items-center border-r border-line bg-surface px-3 text-[length:var(--ctl-fs)] text-muted">ttbooking.in/</span>
                <input
                  id="post-slug"
                  value={v.slug}
                  maxLength={100}
                  className="min-w-0 flex-1 px-3 text-[length:var(--ctl-fs)] text-ink outline-none"
                  onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-")); }}
                  onBlur={() => set("slug", toSlug(v.slug))}
                  aria-invalid={Boolean(errors.slug)}
                />
              </div>
            </FormRow>
            <FormRow label={<Counted text="Summary" n={v.intro.length} max={300} />} htmlFor="post-summary" error={errors.intro}
              help="One or two sentences under the title and on blog cards. Google is sent it when the SEO description is empty.">
              <Textarea id="post-summary" value={v.intro} maxLength={300} rows={3} placeholder="e.g. What to see at Nandi Hills, when to leave Bangalore, and which vehicle suits your group."
                onChange={(e) => set("intro", e.target.value)} />
            </FormRow>
          </Panel>

          <Panel title="Content" description="Blocks show on the post in this order. Headings and places also build its contents list."
            action={<span className="text-xs text-muted tabular-nums">{words} words</span>}>
            <PostBlocksEditor
              blocks={v.blocks}
              onChange={(blocks) => { set("blocks", blocks); setBadBlock(null); }}
              newKey={newKey}
              categories={categories}
              vehicles={vehicles}
              links={links}
              error={errors.blocks}
              errorIndex={badBlock}
            />
          </Panel>

          <Panel title="FAQs" description="Shown at the end of the post and sent to Google as FAQ schema." bodyClassName="space-y-3">
            {v.faqs.map((f, i) => (
              <div key={f.key} className="min-w-0 rounded-2xl border border-line bg-white">
                <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-3 sm:pl-4">
                  <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                    <span className="w-5 shrink-0 text-xs font-medium text-muted tabular-nums">{i + 1}</span>
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><HelpCircle className="size-4" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">FAQ</span>
                      {f.question.trim() && <span className="block truncate text-xs text-muted">{f.question}</span>}
                    </span>
                  </div>
                  <div className="ml-auto flex items-center">
                    <IconButton label="Move up" disabled={i === 0} onClick={() => moveFaq(i, -1)}><ArrowUp /></IconButton>
                    <IconButton label="Move down" disabled={i === v.faqs.length - 1} onClick={() => moveFaq(i, 1)}><ArrowDown /></IconButton>
                    <IconButton danger label="Remove question" onClick={() => set("faqs", v.faqs.filter((_, j) => j !== i))}><Trash2 /></IconButton>
                  </div>
                </header>
                <div className="space-y-4 p-3 sm:p-4">
                  <FormRow label="Question" htmlFor={`post-faq-${i}`}>
                    <Input id={`post-faq-${i}`} placeholder="e.g. How far is Nandi Hills from Bangalore?" value={f.question} maxLength={300}
                      onChange={(e) => setFaq(i, { question: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
                  </FormRow>
                  <FormRow label="Answer" htmlFor={`post-faq-${i}-answer`}>
                    <InlineTextField id={`post-faq-${i}-answer`} label={`Answer ${i + 1}`} placeholder="A short, direct answer" value={f.answer} rows={3} links={links} onChange={(answer) => setFaq(i, { answer })} />
                  </FormRow>
                </div>
              </div>
            ))}
            {errors.faqs && <p className="text-xs font-medium text-red-600" role="alert">{errors.faqs}</p>}
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={() => set("faqs", [...v.faqs, { question: "", answer: "", key: newKey() }])}>
              <Plus aria-hidden /> Add question
            </Button>
          </Panel>

          <Panel title="SEO" description="How the post shows in Google and when shared." bodyClassName="space-y-4">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink/75">Google preview</p>
              <div className="rounded-xl border border-line bg-white px-4 py-3">
                <p className="truncate text-[13px] text-[#4d5156]">ttbooking.in › {v.slug || "your-post"}</p>
                <p className="truncate text-lg leading-snug text-[#1a0dab]">{seoTitle}</p>
                <p className={cn("line-clamp-2 text-[13px] leading-relaxed", description ? "text-[#4d5156]" : "text-muted italic")}>
                  {description || "No description yet. Google will pick text from the post."}
                </p>
              </div>
            </div>
            <FormRow label={<Counted text="SEO title" n={v.meta_title.length} max={60} />} htmlFor="post-seo-title" error={errors.meta_title}
              help="Shown in Google and the browser tab. Leave empty to use the title. Up to 60 characters shows in full.">
              <Input id="post-seo-title" value={v.meta_title} maxLength={70} placeholder={v.title || "Uses the title when empty"} onChange={(e) => set("meta_title", e.target.value)} />
            </FormRow>
            <FormRow label={<Counted text="Description" n={v.meta_description.length} max={160} min={120} />} htmlFor="post-description" error={errors.meta_description}
              help="Shown under the title in Google. Leave empty to use the summary. Aim for 120 to 160 characters.">
              <Textarea id="post-description" value={v.meta_description} maxLength={170} rows={3} placeholder={v.intro || undefined} onChange={(e) => set("meta_description", e.target.value)} />
            </FormRow>
            <FormRow label="Main search phrase" htmlFor="post-focus" error={errors.tags} help="What people type into Google to find this post, e.g. nandi hills tempo traveller. The SEO score checks for it.">
              <Input id="post-focus" value={v.focus} maxLength={60} placeholder="e.g. nandi hills tempo traveller" onChange={(e) => set("focus", e.target.value)} />
            </FormRow>
            <FormRow label="More keywords (optional)" htmlFor="post-keywords" help="Other phrases this post covers. Press Enter after each one.">
              <TagsInput id="post-keywords" value={v.tags} onChange={(t) => set("tags", t)} />
            </FormRow>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <SeoScorePanel result={seo} />
          <Panel title="Status" bodyClassName="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {live ? <Badge tone="green">Published</Badge> : <Badge tone="slate">Draft</Badge>}
              <span className="text-muted">
                {live ? (meta.publishedAt ? `Live since ${formatDate(meta.publishedAt)}` : "Live") : "Only admins can see it"}
              </span>
            </div>
            <FormRow label="Author" htmlFor="post-author" error={errors.author_name} help={`Leave empty to show ${meta.siteName}.`}>
              <Input id="post-author" value={v.author_name} maxLength={80} placeholder={meta.siteName} onChange={(e) => set("author_name", e.target.value)} />
            </FormRow>
            <Checkbox checked={v.featured} onCheckedChange={(c) => set("featured", c)} label="Featured post" description="Adds a Featured label to its blog card." />
          </Panel>

          <Panel title="Thumbnail" description="Shown on blog cards, at the top of the post and in link previews. Wide photos fit best.">
            <ImagePicker id="post-thumbnail" value={v.hero_image_url} onChange={(u) => set("hero_image_url", u)} folder="blog" />
            {errors.hero_image_url && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.hero_image_url}</p>}
          </Panel>
        </div>
      </div>

      <ActionBar>
        {/* Phones: save state and preview on top, the two buttons side by side underneath. Wider screens: one row. */}
        <div className="order-last grid w-full grid-cols-2 gap-2 sm:order-none sm:flex sm:w-auto">
          {live ? (
            <>
              <Button type="button" variant="outline" disabled={pending} onClick={() => save("draft")}>Move to drafts</Button>
              <Button type="button" loading={pending} onClick={publish}>Save changes</Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={pending} onClick={() => save("draft")}>Save draft</Button>
              <Button type="button" loading={pending} onClick={publish}>Publish</Button>
            </>
          )}
        </div>
        <div className="flex w-full min-w-0 items-center justify-between gap-3 sm:contents">
          <span className="flex min-w-0 items-center gap-2">
            <SeoScorePill score={seo.score} />
            <SaveStatus dirty={dirty} msg={msg} isNew={!id} />
          </span>
          {meta.previewUrl && (
            <a href={meta.previewUrl} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700 sm:ml-auto">
              {live ? "View post" : "Preview"} <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </ActionBar>
      <PublishGate open={gate} onOpenChange={setGate} result={seo} live={live} onPublish={() => save("published")} />
    </form>
  );
}

/**
 * Values the server needs: keys removed and empty FAQ rows skipped. Blocks go as they are, so an error about
 * block 5 still points at the fifth block on screen; the server drops empty ones.
 */
function strip({ focus, ...v }: Values): BlogPostInput {
  return {
    ...v,
    tags: [...new Set([focus.trim(), ...v.tags].filter(Boolean))],
    blocks: v.blocks.map(unkey),
    faqs: v.faqs.filter((f) => f.question.trim() || f.answer.trim()).map(({ question, answer }) => ({ question, answer })),
  };
}

function Counted({ text, n, max, min }: { text: string; n: number; max: number; min?: number }) {
  const tone = n > max ? "text-amber-700" : n && min && n < min ? "text-muted" : n ? "text-emerald-700" : "text-muted";
  return (
    <span className="flex items-baseline justify-between gap-2">
      {text}
      <span className={cn("text-xs font-medium tabular-nums", tone)}>{n}/{max}</span>
    </span>
  );
}

function IconButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-30 sm:size-9 [&_svg]:size-4",
        danger ? "text-red-500 hover:bg-red-50 hover:text-red-600" : "text-muted hover:bg-surface hover:text-ink")}>
      {children}
    </button>
  );
}
