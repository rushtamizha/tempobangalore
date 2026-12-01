"use client";

import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn, formatDate, slugify } from "@/lib/utils";
import { deleteBlogPost, saveBlogPost, type BlogPostInput } from "@/modules/admin/blog-actions";
import { leadText, scoreSeo, SEO_TARGET } from "@/modules/cms/seo-score";
import { TagsInput } from "./fields";
import { ImagePicker } from "./image-picker";
import { RichTextEditor, type LinkOption } from "./rich-text-editor";
import { PublishGate, SeoScorePanel, SeoScorePill } from "./seo-score";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "./ui";

type Faq = { question: string; answer: string; key: number };
/** `focus` is the main search phrase; `tags` holds any extra keywords. Saved together as tags = [focus, ...tags]. */
type Values = Omit<BlogPostInput, "faqs"> & { faqs: Faq[]; focus: string };

export interface BlogPostMeta {
  previewUrl: string | null;
  publishedAt: string | null;
  siteName: string;
  justCreated: boolean;
}

/** Where to send the cursor when the server rejects a field. */
const FIELD_IDS: Record<string, string> = {
  title: "post-title", slug: "post-slug", body: "post-body", faqs: "post-faq-0", meta_title: "post-seo-title", meta_description: "post-description",
  tags: "post-focus", structured_data: "post-schema", author_name: "post-author", hero_image_url: "post-thumbnail",
};

const toSlug = (s: string) => slugify(s).replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

/** Single-screen editor for a blog post: content, FAQs, SEO, thumbnail and optional vehicles, saved together. */
export function BlogPostForm({ id, initial, vehicles, links, meta }: {
  id: string | null;
  initial: BlogPostInput;
  vehicles: { slug: string; name: string }[];
  links: LinkOption[];
  meta: BlogPostMeta;
}) {
  const nextKey = useRef(0);
  const withKeys = (faqs: BlogPostInput["faqs"]): Faq[] => faqs.map((f) => ({ ...f, key: nextKey.current++ }));
  const toValues = (x: BlogPostInput): Values => ({ ...x, faqs: withKeys(x.faqs), focus: x.tags[0] ?? "", tags: x.tags.slice(1) });
  const [v, setV] = useState<Values>(() => toValues(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(strip(toValues(initial))));
  const [gate, setGate] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [errors, setErrors] = useState<Record<string, string>>({});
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
        setMsg({ ok: false, text: r.error });
        const first = Object.keys(r.fieldErrors ?? {}).map((k) => FIELD_IDS[k]).find(Boolean);
        if (first) focusField(first);
        if (!id && r.id) replace(`/admin/blog/${r.id}`);
        return;
      }
      setV((p) => ({ ...p, status }));
      setSaved(JSON.stringify(payload));
      setErrors({});
      setMsg({ ok: true, text: status === "published" ? (live ? "Changes are live" : "Post published") : live ? "Post moved to drafts" : "Draft saved" });
      if (!id) replace(`/admin/blog/${r.id}?created=1`);
      else refresh();
    });
  };

  const remove = () => {
    if (!id || !confirm("Delete this post for good? Its FAQs go with it. This can't be undone.")) return;
    start(async () => {
      const r = await deleteBlogPost(id);
      if (r.ok) replace("/admin/blog");
      else setMsg({ ok: false, text: r.error });
    });
  };

  const seoTitle = v.meta_title.trim() || v.title.trim() || "Post title";
  const description = v.meta_description.trim();
  // Live SEO score. Without a description Google shows the start of the post, so that is what gets scored.
  const seo = useMemo(() => scoreSeo({
    keyword: v.focus, heading: v.title, seoTitle: v.meta_title.trim() || v.title, description: description || leadText(v.body),
    slug: v.slug, html: v.body, image: v.hero_image_url, faqs: v.faqs, minWords: 600,
  }), [v.focus, v.title, v.meta_title, description, v.slug, v.body, v.hero_image_url, v.faqs]);
  const publish = () => (seo.score < SEO_TARGET ? setGate(true) : save("published"));

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(v.status); }} noValidate className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel bodyClassName="space-y-4">
            <FormRow label="Title" htmlFor="post-title" required error={errors.title} help="The heading at the top of the post. Start with the phrase people search for.">
              <Input
                id="post-title"
                value={v.title}
                maxLength={140}
                placeholder="e.g. Bangalore to Coorg by Tempo Traveller"
                className="h-12 text-base font-semibold sm:text-lg"
                onChange={(e) => {
                  set("title", e.target.value);
                  if (!slugTouched) set("slug", toSlug(e.target.value));
                }}
              />
            </FormRow>
            <FormRow label="URL" htmlFor="post-slug" error={errors.slug}
              help={live ? "Changing the URL of a live post adds a redirect from the old one." : "Lowercase words joined by hyphens. Filled in from the title."}>
              <div className={cn("flex h-11 items-center overflow-hidden rounded-xl border bg-white transition-colors focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100", errors.slug ? "border-red-300" : "border-line")}>
                <span className="shrink-0 border-r border-line bg-surface px-3 py-2.5 text-sm text-muted">/blog/</span>
                <input
                  id="post-slug"
                  value={v.slug}
                  maxLength={100}
                  className="h-full min-w-0 flex-1 px-3 text-sm outline-none"
                  onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-")); }}
                  onBlur={() => set("slug", toSlug(v.slug))}
                  aria-invalid={Boolean(errors.slug)}
                />
              </div>
            </FormRow>
          </Panel>

          <section aria-labelledby="post-content-h" className="space-y-2">
            <h2 id="post-content-h" className="px-1 text-[15px] font-semibold text-ink">Content</h2>
            <RichTextEditor id="post-body" hint="Start each main part with a Heading. Use Subheading to split a part further. Headings also build the post's table of contents." value={v.body} onChange={(html) => set("body", html)} links={links} invalid={Boolean(errors.body)} />
            {errors.body && <p className="text-xs font-medium text-red-600" role="alert">{errors.body}</p>}
          </section>

          <Panel title="FAQs" description="Shown at the end of the post and sent to Google as FAQ schema." bodyClassName="space-y-3">
            {v.faqs.map((f, i) => (
              <div key={f.key} className="rounded-xl border border-line p-3 sm:p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">Question {i + 1}</span>
                  <div className="flex">
                    <IconButton label="Move up" disabled={i === 0} onClick={() => moveFaq(i, -1)}><ArrowUp /></IconButton>
                    <IconButton label="Move down" disabled={i === v.faqs.length - 1} onClick={() => moveFaq(i, 1)}><ArrowDown /></IconButton>
                    <IconButton danger label="Remove question" onClick={() => set("faqs", v.faqs.filter((_, j) => j !== i))}><Trash2 /></IconButton>
                  </div>
                </div>
                <Input id={`post-faq-${i}`} aria-label={`Question ${i + 1}`} placeholder="e.g. How far is Coorg from Bangalore?" value={f.question} maxLength={300} onChange={(e) => setFaq(i, { question: e.target.value })} />
                <Textarea aria-label={`Answer ${i + 1}`} placeholder="A short, direct answer" value={f.answer} rows={3} maxLength={3000} className="mt-2" onChange={(e) => setFaq(i, { answer: e.target.value })} />
              </div>
            ))}
            {errors.faqs && <p className="text-xs font-medium text-red-600" role="alert">{errors.faqs}</p>}
            <Button type="button" variant="secondary" size="sm" onClick={() => set("faqs", [...v.faqs, { question: "", answer: "", key: nextKey.current++ }])}>
              <Plus aria-hidden /> Add question
            </Button>
          </Panel>

          <Panel title="SEO" description="How the post shows in Google and when shared." bodyClassName="space-y-4">
            <div className="rounded-xl border border-line bg-white p-4" aria-label="Google preview">
              <p className="mb-2 text-xs font-medium text-muted">Google preview</p>
              <p className="truncate text-[13px] text-[#4d5156]">ttbooking.in › blog › {v.slug || "your-post"}</p>
              <p className="truncate text-lg leading-snug text-[#1a0dab]">{seoTitle}</p>
              <p className={cn("line-clamp-2 text-[13px] leading-relaxed", description ? "text-[#4d5156]" : "text-muted italic")}>
                {description || "No description yet. Google will pick text from the post."}
              </p>
            </div>
            <FormRow label={<Counted text="SEO title" n={v.meta_title.length} max={60} />} htmlFor="post-seo-title" error={errors.meta_title}
              help="Shown in Google and the browser tab. Leave empty to use the title. Up to 60 characters shows in full.">
              <Input id="post-seo-title" value={v.meta_title} maxLength={70} placeholder={v.title || "Uses the title when empty"} onChange={(e) => set("meta_title", e.target.value)} />
            </FormRow>
            <FormRow label={<Counted text="Description" n={v.meta_description.length} max={160} min={120} />} htmlFor="post-description" error={errors.meta_description}
              help="Shown under the title in Google and on blog cards. Aim for 120 to 160 characters.">
              <Textarea id="post-description" value={v.meta_description} maxLength={170} rows={3} onChange={(e) => set("meta_description", e.target.value)} />
            </FormRow>
            <FormRow label="Main search phrase" htmlFor="post-focus" error={errors.tags} help="What people type into Google to find this post, e.g. tempo traveller to coorg. The SEO score checks for it.">
              <Input id="post-focus" value={v.focus} maxLength={60} placeholder="e.g. tempo traveller to coorg" onChange={(e) => set("focus", e.target.value)} />
            </FormRow>
            <FormRow label="More keywords (optional)" htmlFor="post-keywords" help="Other phrases this post covers. Press Enter after each one.">
              <TagsInput id="post-keywords" value={v.tags} onChange={(t) => set("tags", t)} />
            </FormRow>
            <details className="group rounded-xl border border-line" open={Boolean(v.structured_data) || Boolean(errors.structured_data)}>
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ink marker:hidden">
                Custom schema <span className="font-normal text-muted">(optional)</span>
              </summary>
              <div className="border-t border-line p-4">
                <FormRow htmlFor="post-schema" error={errors.structured_data}
                  help="JSON-LD for extra rich results, such as HowTo. Article, FAQ and breadcrumb schema are added for you.">
                  <Textarea id="post-schema" value={v.structured_data} rows={8} spellCheck={false} className="font-mono text-xs"
                    placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "HowTo",\n  …\n}'}
                    onChange={(e) => set("structured_data", e.target.value)} />
                </FormRow>
              </div>
            </details>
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
            {id && (
              <Button type="button" variant="danger-soft" size="sm" className="w-fit" onClick={remove} disabled={pending}>
                <Trash2 aria-hidden /> Delete post
              </Button>
            )}
          </Panel>

          <Panel title="Thumbnail" description="Shown on blog cards, at the top of the post and in link previews.">
            <ImagePicker id="post-thumbnail" value={v.hero_image_url} onChange={(u) => set("hero_image_url", u)} folder="blog" />
            {errors.hero_image_url && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.hero_image_url}</p>}
          </Panel>

          <Panel title="Vehicles" description="Optional. Vehicle cards with seats and fares, shown after the post." bodyClassName="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-muted">{v.vehicles.length ? `${v.vehicles.length} selected` : "None selected"}</span>
                <span className="flex gap-3">
                  <button type="button" className="font-semibold text-brand-600 hover:text-brand-700" onClick={() => set("vehicles", vehicles.map((m) => m.slug))}>Select all</button>
                  {v.vehicles.length > 0 && <button type="button" className="font-semibold text-muted hover:text-ink" onClick={() => set("vehicles", [])}>Clear</button>}
                </span>
              </div>
              <div role="group" aria-label="Vehicles to show" className="flex flex-wrap gap-1.5">
                {vehicles.map((m) => {
                  const on = v.vehicles.includes(m.slug);
                  return (
                    <button key={m.slug} type="button" aria-pressed={on}
                      onClick={() => set("vehicles", on ? v.vehicles.filter((s) => s !== m.slug) : [...v.vehicles, m.slug])}
                      className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white text-ink/75 hover:border-brand-300")}>
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <Checkbox checked={v.show_fares} onCheckedChange={(c) => set("show_fares", c)} label="Show the fare table"
              description="Per-km rates, driver allowance and local packages for the vehicles picked above, or for every vehicle if none are picked." />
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

/** Values the server needs: FAQ keys removed, empty FAQ rows skipped. */
function strip({ focus, ...v }: Values): BlogPostInput {
  return {
    ...v,
    tags: [...new Set([focus.trim(), ...v.tags].filter(Boolean))],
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
      className={cn("grid size-10 place-items-center rounded-lg sm:size-8 transition-colors disabled:opacity-30 [&_svg]:size-4",
        danger ? "text-red-500 hover:bg-red-50 hover:text-red-600" : "text-muted hover:bg-surface hover:text-ink")}>
      {children}
    </button>
  );
}
