"use client";

import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn, formatDate, slugify } from "@/lib/utils";
import { deleteSeoPage, saveSeoPage, type SeoPageInput } from "@/modules/admin/page-actions";
import { blocksToHtml, scoreSeo, SEO_TARGET } from "@/modules/cms/seo-score";
import { TagsInput } from "./fields";
import { ImagePicker } from "./image-picker";
import { newBlockKey, PageBlocksEditor, type PageBlock } from "./page-blocks-editor";
import { RichTextEditor, type LinkOption } from "./rich-text-editor";
import { PublishGate, SeoScorePanel, SeoScorePill } from "./seo-score";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "./ui";

type Faq = { question: string; answer: string; key: number };
/** `focus` is the main search phrase; `tags` holds any extra keywords. Saved together as tags = [focus, ...tags]. */
type Values = Omit<SeoPageInput, "blocks" | "faqs"> & { blocks: PageBlock[]; faqs: Faq[]; focus: string };
type Kind = SeoPageInput["blocks"][number]["kind"];
export type InitialSeoPage = Omit<SeoPageInput, "blocks"> & { blocks: Omit<PageBlock, "key">[] };

const PAGE_TYPES = [
  { value: "service", label: "Service", hint: "A service you offer, e.g. wedding transport. Lives under /services/." },
  { value: "route", label: "Route", hint: "A trip between two places, e.g. Bangalore to Mysore." },
  { value: "location", label: "Place", hint: "A town or area you serve." },
  { value: "custom", label: "Other page", hint: "Any other landing page." },
  { value: "vehicle_category", label: "Vehicle type", hint: "Adds a heading, blocks and FAQs to a fleet page, e.g. all Tempo Travellers." },
  { value: "vehicle", label: "Vehicle", hint: "Adds a heading, blocks and FAQs to one vehicle's page." },
];
const TRIPS = [
  { value: "round_trip", label: "Round trip" },
  { value: "one_way", label: "One way" },
  { value: "local", label: "Local package" },
  { value: "airport", label: "Airport transfer" },
];
const ADVANCED = new Set(["canonical_url", "og_image_url", "structured_data", "sort_order"]);
/** Where to send the cursor when the server rejects a field. */
const FIELD_IDS: Record<string, string> = {
  type: "page-type", category_id: "page-category", model_id: "page-model", h1: "page-h1", title: "page-title", slug: "page-slug", intro: "page-intro",
  body: "page-body", blocks: "page-blocks", faqs: "page-faq-0", meta_title: "page-seo-title", meta_description: "page-description",
  hero_image_url: "page-image", tags: "page-focus", prefill_trip_type: "page-trip", route_origin: "page-origin", route_destination: "page-destination",
  route_distance_km: "page-distance", route_duration_text: "page-duration", canonical_url: "page-canonical", og_image_url: "page-og",
  structured_data: "page-schema", sort_order: "page-order",
};

const cleanSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9/-]+/g, "-").replace(/-{2,}/g, "-").replace(/\/{2,}/g, "/");
const tidySlug = (s: string) => cleanSlug(s).split("/").map((seg) => seg.replace(/^-+|-+$/g, "")).filter(Boolean).join("/");
const autoSlug = (type: string, heading: string) => {
  const base = slugify(heading).replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
  return type === "service" && base ? `services/${base}` : base;
};
const isAttached = (type: string) => type === "vehicle_category" || type === "vehicle";

export interface SeoPageMeta { previewUrl: string | null; liveUrl: string | null; publishedAt: string | null; justCreated: boolean }

/** Single-screen editor for an SEO landing page: heading, content, blocks, FAQs and search details, saved together. */
export function SeoPageForm({ id, initial, categories, models, links, meta }: {
  id: string | null;
  initial: InitialSeoPage;
  categories: { id: string; slug: string; name: string }[];
  models: { id: string; slug: string; name: string }[];
  links: LinkOption[];
  meta: SeoPageMeta;
}) {
  const faqKey = useRef(0);
  const toValues = (x: InitialSeoPage): Values => ({
    ...x,
    blocks: x.blocks.map((b) => ({ ...b, key: newBlockKey() })),
    faqs: x.faqs.map((f) => ({ ...f, key: faqKey.current++ })),
    focus: x.tags[0] ?? "",
    tags: x.tags.slice(1),
  });
  const [v, setV] = useState<Values>(() => toValues(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(strip(toValues(initial))));
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gate, setGate] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(
    meta.justCreated ? { ok: true, text: initial.status === "published" ? "Page published" : "Draft saved" } : null,
  );
  const { pending, start, replace, refresh } = useTransitionRouter();

  const dirty = JSON.stringify(strip(v)) !== saved;
  const live = initial.status === "published";
  const attached = isAttached(v.type);
  useUnsavedWarning(dirty);

  // Drop ?created=1 so a reload doesn't repeat the message.
  useEffect(() => {
    if (meta.justCreated) window.history.replaceState(null, "", window.location.pathname);
  }, [meta.justCreated]);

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
    const payload = strip({ ...v, status, slug: tidySlug(v.slug) });
    start(async () => {
      const r = await saveSeoPage(id, payload);
      if (!r.ok) {
        const fe = r.fieldErrors ?? {};
        setErrors(fe);
        setMsg({ ok: false, text: r.error });
        if (Object.keys(fe).some((k) => ADVANCED.has(k))) setAdvancedOpen(true);
        const first = Object.keys(fe).map((k) => FIELD_IDS[k]).find(Boolean);
        if (first) requestAnimationFrame(() => focusField(first));
        if (!id && r.id) replace(`/admin/pages/${r.id}`);
        return;
      }
      setV((p) => ({ ...p, status, slug: payload.slug }));
      setSaved(JSON.stringify(payload));
      setErrors({});
      setMsg({ ok: true, text: status === "published" ? (live ? "Changes are live" : "Page published") : live ? "Page moved to drafts" : "Draft saved" });
      if (!id) replace(`/admin/pages/${r.id}?created=1`);
      else refresh();
    });
  };

  const remove = () => {
    if (!id || !confirm("Delete this page for good? Its blocks and FAQs go with it. This can't be undone.")) return;
    start(async () => {
      const r = await deleteSeoPage(id);
      if (r.ok) replace("/admin/pages");
      else setMsg({ ok: false, text: r.error });
    });
  };

  const category = categories.find((c) => c.id === v.category_id);
  const model = models.find((m) => m.id === v.model_id);
  const crumbs = attached
    ? (v.type === "vehicle" ? ["vehicles", model?.slug ?? "vehicle"] : ["fleet", category?.slug ?? "vehicle-type"])
    : (v.slug ? tidySlug(v.slug).split("/") : ["your-page"]);
  const urlPath = crumbs.join("/");
  const openUrl = live ? meta.liveUrl : meta.previewUrl;
  const seoTitle = v.meta_title.trim() || v.h1.trim() || "Page heading";
  const description = v.meta_description.trim() || v.intro.trim();
  // Live SEO score over everything visitors read: main content (not shown on vehicle pages) plus the blocks.
  const seo = useMemo(() => scoreSeo({
    keyword: v.focus, heading: v.h1, seoTitle: v.meta_title.trim() || v.h1, description, slug: urlPath, intro: v.intro,
    html: `${attached ? "" : v.body}${blocksToHtml(v.blocks)}`, image: v.hero_image_url, faqs: v.faqs, minWords: 300,
  }), [v.focus, v.h1, v.meta_title, description, urlPath, v.intro, attached, v.body, v.blocks, v.hero_image_url, v.faqs]);
  const publish = () => (seo.score < SEO_TARGET ? setGate(true) : save("published"));

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(v.status); }} noValidate className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel bodyClassName="space-y-4">
            <FormRow label="Page type" htmlFor="page-type" error={errors.type} help={PAGE_TYPES.find((t) => t.value === v.type)?.hint}>
              <Select id="page-type" value={v.type} options={PAGE_TYPES}
                onValueChange={(t) => {
                  set("type", t as Values["type"]);
                  if (!slugTouched) set("slug", autoSlug(t, v.h1));
                }} />
            </FormRow>
            {v.type === "vehicle_category" && (
              <FormRow label="Vehicle type" htmlFor="page-category" required error={errors.category_id} help={category ? `Shows on /fleet/${category.slug}.` : "The fleet page this content is added to."}>
                <Select id="page-category" value={v.category_id} placeholder="Pick a vehicle type" options={categories.map((c) => ({ value: c.id, label: c.name }))} onValueChange={(x) => set("category_id", x)} />
              </FormRow>
            )}
            {v.type === "vehicle" && (
              <FormRow label="Vehicle" htmlFor="page-model" required error={errors.model_id} help={model ? `Shows on /vehicles/${model.slug}.` : "The vehicle page this content is added to."}>
                <Select id="page-model" value={v.model_id} placeholder="Pick a vehicle" options={models.map((m) => ({ value: m.id, label: m.name }))} onValueChange={(x) => set("model_id", x)} />
              </FormRow>
            )}
            <FormRow label="Page heading" htmlFor="page-h1" required error={errors.h1} help="The big title at the top of the page. Start with what people search for.">
              <Input id="page-h1" value={v.h1} maxLength={140} placeholder="e.g. Tempo Traveller for weddings in Bangalore" className="h-12 text-base font-semibold sm:text-lg"
                onChange={(e) => {
                  set("h1", e.target.value);
                  if (!slugTouched) set("slug", autoSlug(v.type, e.target.value));
                }} />
            </FormRow>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormRow label="Short name" htmlFor="page-title" error={errors.title} help="Used in menus, breadcrumbs and links. Leave empty to use the heading.">
                <Input id="page-title" value={v.title} maxLength={120} placeholder={v.h1 || "e.g. Wedding transport"} onChange={(e) => set("title", e.target.value)} />
              </FormRow>
              {!attached && (
                <FormRow label="Web address" htmlFor="page-slug" error={errors.slug}
                  help={live ? "Changing the address of a live page adds a redirect from the old one." : v.type === "service" ? "Service pages start with services/." : "Filled in from the heading."}>
                  <div className={cn("flex h-11 items-center overflow-hidden rounded-xl border bg-white transition-colors focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100", errors.slug ? "border-red-300" : "border-line")}>
                    <span className="shrink-0 border-r border-line bg-surface px-3 py-2.5 text-sm text-muted">/</span>
                    <input id="page-slug" value={v.slug} maxLength={120} className="h-full min-w-0 flex-1 px-3 text-sm outline-none" aria-invalid={Boolean(errors.slug)}
                      onChange={(e) => { setSlugTouched(true); set("slug", cleanSlug(e.target.value)); }}
                      onBlur={() => set("slug", tidySlug(v.slug))} />
                  </div>
                </FormRow>
              )}
            </div>
            <FormRow label="Opening line" htmlFor="page-intro" error={errors.intro} help={attached ? "One or two sentences under the heading." : "One or two sentences under the heading, next to the booking form."}>
              <Textarea id="page-intro" value={v.intro} rows={2} maxLength={400} onChange={(e) => set("intro", e.target.value)} />
            </FormRow>
          </Panel>

          {attached ? (
            <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-3 text-sm text-muted">
              {v.type === "vehicle" ? "Vehicle" : "Fleet"} pages show the heading, opening line, blocks and FAQs. To add paragraphs, add a Text block below.
            </p>
          ) : (
            <section aria-labelledby="page-content-h" className="space-y-2">
              <h2 id="page-content-h" className="px-1 text-[15px] font-semibold text-ink">Main content</h2>
              <RichTextEditor id="page-body" value={v.body} onChange={(html) => set("body", html)} links={links} invalid={Boolean(errors.body)} />
              {errors.body && <p className="text-xs font-medium text-red-600" role="alert">{errors.body}</p>}
            </section>
          )}

          <Panel title="Blocks" description="Extra parts below the main content: vehicles, fares, photos, trip stops and more. Visitors see them in this order.">
            <PageBlocksEditor blocks={v.blocks} onChange={(b) => set("blocks", b)} links={links} error={errors.blocks}
              categoryOptions={categories.map((c) => ({ value: c.slug, label: c.name }))} modelOptions={models.map((m) => ({ value: m.slug, label: m.name }))} />
          </Panel>

          <Panel title="FAQs" description="Shown near the end of the page and sent to Google as FAQ schema." bodyClassName="space-y-3">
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
                <Input id={`page-faq-${i}`} aria-label={`Question ${i + 1}`} placeholder="e.g. Is fuel included in the fare?" value={f.question} maxLength={300} onChange={(e) => setFaq(i, { question: e.target.value })} />
                <Textarea aria-label={`Answer ${i + 1}`} placeholder="A short, direct answer" value={f.answer} rows={3} maxLength={3000} className="mt-2" onChange={(e) => setFaq(i, { answer: e.target.value })} />
              </div>
            ))}
            {errors.faqs && <p className="text-xs font-medium text-red-600" role="alert">{errors.faqs}</p>}
            <Button type="button" variant="secondary" size="sm" onClick={() => set("faqs", [...v.faqs, { question: "", answer: "", key: faqKey.current++ }])}>
              <Plus aria-hidden /> Add question
            </Button>
          </Panel>

          <Panel title="Google search" description="How the page shows in Google and when shared." bodyClassName="space-y-4">
            <div className="rounded-xl border border-line bg-white p-4" aria-label="Google preview">
              <p className="mb-2 text-xs font-medium text-muted">Google preview</p>
              <p className="truncate text-[13px] text-[#4d5156]">ttbooking.in › {crumbs.join(" › ")}</p>
              <p className="truncate text-lg leading-snug text-[#1a0dab]">{seoTitle}</p>
              <p className={cn("line-clamp-2 text-[13px] leading-relaxed", description ? "text-[#4d5156]" : "text-muted italic")}>
                {description || "No description yet. Google will pick text from the page."}
              </p>
            </div>
            <FormRow label={<Counted text="Search title" n={v.meta_title.length} max={60} />} htmlFor="page-seo-title" error={errors.meta_title}
              help="The blue link in Google and the browser tab text. Leave empty to use the heading. Up to 60 characters shows in full.">
              <Input id="page-seo-title" value={v.meta_title} maxLength={70} placeholder={v.h1 || "Uses the heading when empty"} onChange={(e) => set("meta_title", e.target.value)} />
            </FormRow>
            <FormRow label={<Counted text="Description" n={v.meta_description.length} max={160} min={120} />} htmlFor="page-description" error={errors.meta_description}
              help="The grey text under the link. Aim for 120 to 160 characters. Leave empty to use the opening line.">
              <Textarea id="page-description" value={v.meta_description} maxLength={170} rows={3} onChange={(e) => set("meta_description", e.target.value)} />
            </FormRow>
            <FormRow label="Main search phrase" htmlFor="page-focus" error={errors.tags} help="What people type into Google to find this page, e.g. tempo traveller for wedding in bangalore. The SEO score checks for it.">
              <Input id="page-focus" value={v.focus} maxLength={60} placeholder="e.g. tempo traveller for wedding in bangalore" onChange={(e) => set("focus", e.target.value)} />
            </FormRow>
            <FormRow label="More keywords (optional)" htmlFor="page-keywords" help="Other phrases this page covers. Press Enter after each one.">
              <TagsInput id="page-keywords" value={v.tags} onChange={(t) => set("tags", t)} />
            </FormRow>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <SeoScorePanel result={seo} />
          <Panel title="Status" bodyClassName="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {live ? <Badge tone="green">Published</Badge> : <Badge tone="slate">Draft</Badge>}
              <span className="text-muted">{live ? (meta.publishedAt ? `Live since ${formatDate(meta.publishedAt)}` : "Live") : "Only admins can see it"}</span>
            </div>
            {!attached && (
              <Checkbox checked={v.show_in_directory} onCheckedChange={(c) => set("show_in_directory", c)} label="List in site menus"
                description="Adds a link on the home page, in the footer and under related pages." />
            )}
            <Checkbox checked={v.featured} onCheckedChange={(c) => set("featured", c)} label="Feature it" description="Lists it before other pages." />
            {id && (
              <Button type="button" variant="danger-soft" size="sm" className="w-fit" onClick={remove} disabled={pending}>
                <Trash2 aria-hidden /> Delete page
              </Button>
            )}
          </Panel>

          <Panel title="Main image" description={attached ? "Used when the page is shared." : "Shown behind the heading and when the page is shared."}>
            <ImagePicker id="page-image" value={v.hero_image_url} onChange={(u) => set("hero_image_url", u)} folder="pages" />
            {errors.hero_image_url && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.hero_image_url}</p>}
          </Panel>

          {!attached && (
            <Panel title="Booking form" description="The form at the top of the page, ready for this trip." bodyClassName="space-y-4">
              <FormRow label="Trip type picked first" htmlFor="page-trip" error={errors.prefill_trip_type}>
                <Select id="page-trip" value={v.prefill_trip_type || "round_trip"} options={TRIPS} onValueChange={(t) => set("prefill_trip_type", t as Values["prefill_trip_type"])} />
              </FormRow>
              {v.type === "route" && (
                <FormRow label="From" htmlFor="page-origin" error={errors.route_origin}>
                  <Input id="page-origin" value={v.route_origin} maxLength={80} placeholder="e.g. Bangalore" onChange={(e) => set("route_origin", e.target.value)} />
                </FormRow>
              )}
              {(v.type === "route" || v.type === "location") && (
                <FormRow label={v.type === "route" ? "To" : "Place name"} htmlFor="page-destination" error={errors.route_destination} help="Filled in as the destination in the booking form.">
                  <Input id="page-destination" value={v.route_destination} maxLength={80} placeholder={v.type === "route" ? "e.g. Mysore" : "e.g. Whitefield"} onChange={(e) => set("route_destination", e.target.value)} />
                </FormRow>
              )}
              {v.type === "route" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FormRow label="Distance (km)" htmlFor="page-distance" error={errors.route_distance_km}>
                      <Input id="page-distance" inputMode="numeric" value={v.route_distance_km} maxLength={4} placeholder="145" onChange={(e) => set("route_distance_km", e.target.value.replace(/\D/g, ""))} />
                    </FormRow>
                    <FormRow label="Drive time" htmlFor="page-duration" error={errors.route_duration_text}>
                      <Input id="page-duration" value={v.route_duration_text} maxLength={40} placeholder="3 to 4 hrs" onChange={(e) => set("route_duration_text", e.target.value)} />
                    </FormRow>
                  </div>
                  <Checkbox checked={v.route_verified} onCheckedChange={(c) => set("route_verified", c)} label="Distance and time checked"
                    description="Shows them in a Route facts block. Tick only after checking on a map." />
                </>
              )}
            </Panel>
          )}

          <details className="group overflow-hidden rounded-2xl border border-line/80 bg-white" open={advancedOpen}
            onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-sm font-semibold text-ink sm:text-[15px]">Advanced</span>
                <span className="block text-xs text-muted">Search engine settings. Most pages don&apos;t need these.</span>
              </span>
              <ArrowDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="space-y-4 border-t border-line/80 p-4 sm:p-5">
              <Switch checked={v.robots_index} onCheckedChange={(c) => set("robots_index", c)} label="Show in Google" description="Turn off to keep this page out of search results." />
              <Switch checked={v.robots_follow} onCheckedChange={(c) => set("robots_follow", c)} label="Let Google follow its links" />
              <FormRow label="Share image" htmlFor="page-og" error={errors.og_image_url} help="Picture for WhatsApp and social posts. Leave empty to use the main image.">
                <ImagePicker id="page-og" value={v.og_image_url} onChange={(u) => set("og_image_url", u)} folder="pages" />
              </FormRow>
              <FormRow label="Main address (canonical)" htmlFor="page-canonical" error={errors.canonical_url} help="Only for a page that repeats another one. Leave empty.">
                <Input id="page-canonical" value={v.canonical_url} maxLength={500} placeholder="https://ttbooking.in/…" onChange={(e) => set("canonical_url", e.target.value)} />
              </FormRow>
              <FormRow label="Order in lists" htmlFor="page-order" error={errors.sort_order} help="Lower numbers come first.">
                <Input id="page-order" type="number" inputMode="numeric" value={String(v.sort_order)} onChange={(e) => set("sort_order", Number.parseInt(e.target.value || "0", 10) || 0)} />
              </FormRow>
              <FormRow label="Custom schema" htmlFor="page-schema" error={errors.structured_data}
                help="JSON-LD for extra rich results. Service, FAQ and breadcrumb schema are added for you.">
                <Textarea id="page-schema" value={v.structured_data} rows={6} spellCheck={false} className="font-mono text-xs" placeholder='{ "@context": "https://schema.org", "@type": "…" }'
                  onChange={(e) => set("structured_data", e.target.value)} />
              </FormRow>
            </div>
          </details>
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
          {openUrl && (
            <a href={openUrl} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700 sm:ml-auto">
              {live ? "View page" : "Preview"} <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </ActionBar>
      <PublishGate open={gate} onOpenChange={setGate} result={seo} live={live} onPublish={() => save("published")} />
    </form>
  );
}

/** Values the server needs: list keys removed, empty FAQ rows skipped. */
function strip({ focus, ...v }: Values): SeoPageInput {
  return {
    ...v,
    tags: [...new Set([focus.trim(), ...v.tags].filter(Boolean))],
    blocks: v.blocks.map((b) => ({ id: b.id, kind: b.kind as Kind, heading: b.heading, is_enabled: b.is_enabled, data: b.data })),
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
