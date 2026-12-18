"use client";

import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, ExternalLink, FileText, HelpCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PAGE_ICON } from "@/components/info/page-icons";
import { LINK_ICONS } from "@/components/site/link-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useTransitionRouter } from "@/lib/use-transition-router";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn, formatDate, slugify } from "@/lib/utils";
import { saveSitePage } from "@/modules/admin/site-page-actions";
import { cleanPageBlocks, fillTokens, PAGE_TOKENS, type PageBlock, type TokenValues } from "@/modules/content/page-blocks";
import {
  PAGE_MENU_LABELS, PAGE_MENUS, shownTitle, SITE_PAGE_LIMITS as MAX, type PageBand, type PageFact, type PageFaq, type PageMenu, type SitePageInput,
} from "@/modules/content/site-pages";
import { InlineTextField, type LinkOption } from "./inline-text-field";
import { IconSelect, PageBlocksEditor, type EditorPageBlock } from "./page-blocks-editor";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "./ui";

/** A page as the editor opens it, every part filled in: a built-in page's own facts, content and questions too. */
export interface SitePageDraft {
  menu: PageMenu;
  name: string;
  line: string;
  heading: string;
  summary: string;
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  dated: boolean;
  numbered: boolean;
  faqHeading: string;
  band: PageBand | null;
  facts: PageFact[];
  blocks: PageBlock[];
  faqs: PageFaq[];
  /** The address after ttbooking.in/. */
  address: string;
}

type Keyed<T> = T & { key: number };
interface Values extends Omit<SitePageDraft, "facts" | "blocks" | "faqs" | "band"> {
  facts: Keyed<PageFact>[];
  blocks: EditorPageBlock[];
  faqs: Keyed<PageFaq>[];
  bandOn: boolean;
  band: PageBand;
}

const NEW_BAND: PageBand = { heading: "", text: "", label: "Start booking", href: "/book" };
const MENU_HELP: Record<PageMenu, string> = {
  company: "The Company menu at the top of every page, and the footer.",
  policies: "The Policies menu, the footer, and the cards at the end of each policy.",
  none: "Only people with the link find it. Link to it from a button or another page.",
};

const toSlug = (s: string) => slugify(s).replace(/^-+|-+$/g, "").slice(0, MAX.address).replace(/-+$/, "");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const unkey = <T extends { key: number }>(x: T): Omit<T, "key"> => {
  const copy: Partial<T> = { ...x };
  delete copy.key;
  return copy as Omit<T, "key">;
};
const tidyFacts = (facts: PageFact[]) => facts.map((f) => ({ icon: f.icon, value: oneLine(f.value), label: oneLine(f.label) }));
const tidyFaqs = (faqs: PageFaq[]) => faqs.map((f) => ({ question: oneLine(f.question), answer: f.answer.trim() }));

/**
 * What the server is sent. Empty key facts and questions are left out, and `factIndex` and `faqIndex` say which row
 * on screen each one sent came from, to put the server's errors on the right row. On a built-in page, facts, content
 * and questions that match what the page came with go as null, so they keep following the settings and the prices.
 */
function toPayload(v: Values, original: SitePageDraft | null, added: boolean) {
  const factRows = v.facts.map((f, i) => ({ f, i })).filter(({ f }) => f.value.trim() || f.label.trim());
  const faqRows = v.faqs.map((f, i) => ({ f, i })).filter(({ f }) => f.question.trim() || f.answer.trim());
  const facts = factRows.map(({ f }) => ({ icon: f.icon, value: f.value, label: f.label }));
  const faqs = faqRows.map(({ f }) => ({ question: f.question, answer: f.answer }));
  // Blocks go as they are, so an error about block 5 points at the fifth block on screen. The server drops empty ones.
  const blocks = v.blocks.map((b) => unkey(b) as PageBlock);
  const payload: SitePageInput = {
    menu: v.menu, name: v.name, line: v.line, heading: v.heading, summary: v.summary, seoTitle: v.seoTitle, seoDescription: v.seoDescription,
    eyebrow: v.eyebrow, dated: v.dated, numbered: v.numbered, faqHeading: v.faqHeading,
    band: v.bandOn ? { ...v.band } : null,
    facts: original && same(tidyFacts(facts), tidyFacts(original.facts)) ? null : facts,
    blocks: original && same(cleanPageBlocks(blocks), cleanPageBlocks(original.blocks)) ? null : blocks,
    faqs: original && same(tidyFaqs(faqs), tidyFaqs(original.faqs)) ? null : faqs,
    ...(added ? { address: v.address } : {}),
  };
  return { payload, factIndex: factRows.map((r) => r.i), faqIndex: faqRows.map((r) => r.i) };
}

/** The draft as the editor holds it: each row with a key that stays put while rows move. */
const valuesOf = (d: SitePageDraft, newKey: () => number): Values => ({
  ...d,
  facts: d.facts.map((f) => ({ ...f, key: newKey() })),
  blocks: d.blocks.map((b) => ({ ...b, key: newKey() })),
  faqs: d.faqs.map((f) => ({ ...f, key: newKey() })),
  bandOn: d.band !== null,
  band: d.band ?? NEW_BAND,
});

/** Moves "facts.0.value" to the row it came from on screen. */
function onScreen(errors: Record<string, string>, factIndex: number[], faqIndex: number[]) {
  return Object.fromEntries(Object.entries(errors).map(([k, message]) => {
    const [field, index, ...rest] = k.split(".");
    const rows = field === "facts" ? factIndex : field === "faqs" ? faqIndex : null;
    if (!rows || index === undefined || !/^\d+$/.test(index)) return [k, message];
    return [[field, rows[Number(index)] ?? index, ...rest].join("."), message];
  }));
}

/**
 * The editor for About Us, a policy or an added page, laid out like the blog post editor: the heading, where the page
 * is listed, key facts, the content as blocks, questions, the closing band and the Google text, saved together.
 */
export function SitePageForm({ slug, builtIn, initial, original, own, links, tokens, changedAt, justCreated }: {
  /** Null for a page being added. */
  slug: string | null;
  builtIn: boolean;
  initial: SitePageDraft;
  /** A built-in page as it came with the site, for Restore original text. */
  original: SitePageDraft | null;
  /** The parts of a built-in page that still follow the settings, the fleet and the prices. */
  own: { facts: boolean; blocks: boolean; faqs: boolean };
  links: LinkOption[];
  /** The values from Settings that {phone} and the others stand for. */
  tokens: TokenValues;
  /** When the words on the page last changed, for the "Updated" date. */
  changedAt: string | null;
  justCreated: boolean;
}) {
  const nextKey = useRef(0);
  const newKey = () => nextKey.current++;
  const toValues = (d: SitePageDraft) => valuesOf(d, newKey);
  const added = !builtIn;
  const [v, setV] = useState<Values>(() => toValues(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(toPayload(toValues(initial), original, added).payload));
  const [addressTouched, setAddressTouched] = useState(Boolean(slug));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [badBlock, setBadBlock] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(justCreated ? { ok: true, text: "Page added. The website shows it now." } : null);
  const { pending, start, replace, refresh } = useTransitionRouter();

  const current = useMemo(() => toPayload(v, original, added), [v, original, added]);
  const dirty = JSON.stringify(current.payload) !== saved;
  const originalPayload = useMemo(() => (original ? JSON.stringify(toPayload(valuesOf(original, () => 0), original, false).payload) : null), [original]);
  const isOriginal = originalPayload === JSON.stringify(current.payload);
  useUnsavedWarning(dirty);

  // Drop ?created=1 so a reload doesn't repeat the message.
  useEffect(() => {
    if (justCreated) window.history.replaceState(null, "", window.location.pathname);
  }, [justCreated]);

  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((p) => ({ ...p, [k]: value }));
    setErrors((e) => (e[k as string] ? { ...e, [k]: "" } : e));
  };
  const clear = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? { ...e, ...Object.fromEntries(keys.map((k) => [k, ""])) } : e));
  const setBand = (patch: Partial<PageBand>) => {
    set("band", { ...v.band, ...patch });
    clear(...Object.keys(patch).map((k) => `band.${k}`));
  };
  // A new page's address follows its name, or its heading while it has no name, until it is changed by hand.
  const follow = (name: string, heading: string) => {
    if (!addressTouched) set("address", toSlug(name || heading));
  };

  const fieldIds = (): [string, string][] => [
    ["heading", "page-heading"], ["summary", "page-summary"], ["eyebrow", "page-eyebrow"],
    ["menu", "page-menu"], ["name", "page-name"], ["line", "page-line"], ["address", "page-address"],
    ...v.facts.flatMap((_, i): [string, string][] => [[`facts.${i}.value`, `page-fact-${i}`], [`facts.${i}.label`, `page-fact-${i}-label`]]),
    ["facts", "page-facts"], ["blocks", "page-blocks"], ["faqHeading", "page-faq-heading"],
    ...v.faqs.flatMap((_, i): [string, string][] => [[`faqs.${i}.question`, `page-faq-${i}`], [`faqs.${i}.answer`, `page-faq-${i}-answer`]]),
    ["faqs", "page-faqs"],
    ["band.heading", "page-band-heading"], ["band.text", "page-band-text"], ["band.label", "page-band-label"], ["band.href", "page-band-href"],
    ["seoTitle", "page-seo-title"], ["seoDescription", "page-description"],
  ];

  const save = () => {
    const { payload, factIndex, faqIndex } = current;
    start(async () => {
      const r = await saveSitePage(slug, payload);
      if (!r.ok) {
        const shown = onScreen(r.fieldErrors ?? {}, factIndex, faqIndex);
        setErrors(shown);
        setBadBlock(r.block ?? null);
        setMsg({ ok: false, text: r.error });
        const first = fieldIds().find(([k]) => shown[k]);
        if (first) focusField(first[0] === "blocks" && r.block !== undefined ? `page-block-${r.block}` : first[1]);
        return;
      }
      setSaved(JSON.stringify(payload));
      setErrors({});
      setBadBlock(null);
      setMsg({ ok: true, text: "Saved. The website shows it now." });
      if (!slug) replace(`/admin/pages/${r.id}?created=1`);
      else if (r.id !== slug) replace(`/admin/pages/${r.id}`);
      else refresh();
    });
  };

  const restore = () => {
    if (!original) return;
    setV(toValues(original));
    setErrors({});
    setBadBlock(null);
  };

  // The preview shows the page as visitors see it: {phone} and the others filled in, the empty parts as the page fills them.
  const plain = (s: string) => fillTokens(s, tokens, { links: false });
  const name = v.name.trim() || v.heading.trim() || "Page name";
  const heading = plain(v.heading.trim()) || "Heading";
  const summary = plain(v.summary.trim());
  const eyebrow = v.dated ? `Updated ${formatDate(changedAt ?? new Date().toISOString())}` : plain(v.eyebrow.trim());
  const address = (slug && builtIn ? slug : v.address) || "page-address";
  const title = shownTitle(plain(v.seoTitle.trim()) || heading);
  const description = plain(v.seoDescription.trim()) || summary;
  const Icon = LINK_ICONS[`/${slug}`] ?? FileText;

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Page" description="The heading at the top of the page and the sentences under it." bodyClassName="space-y-4">
            <FormRow label={<Counted text="Heading" n={v.heading.length} max={MAX.heading} />} htmlFor="page-heading" required error={errors.heading}
              help="The large heading at the top of the page.">
              <Input id="page-heading" value={v.heading} maxLength={MAX.heading} placeholder={original?.heading ?? "e.g. Vehicles for weddings"} className="font-semibold"
                onChange={(e) => { set("heading", e.target.value); follow(v.name, e.target.value); }} />
            </FormRow>
            <FormRow label={<Counted text="Summary" n={v.summary.length} max={MAX.summary} />} htmlFor="page-summary" required error={errors.summary}
              help="One or two sentences under the heading.">
              <Textarea id="page-summary" value={v.summary} maxLength={MAX.summary} rows={3} placeholder={original?.summary ?? "One or two sentences on what the page covers."}
                onChange={(e) => set("summary", e.target.value)} />
            </FormRow>
            <FormRow label="Small line above the heading (optional)" htmlFor="page-eyebrow" error={errors.eyebrow}
              help={v.dated ? "Not shown while the page shows the date of its last change." : "A word or two, such as Policies. Leave it empty for none."}>
              <Input id="page-eyebrow" value={v.eyebrow} maxLength={MAX.eyebrow} placeholder="e.g. Policies" disabled={v.dated} onChange={(e) => set("eyebrow", e.target.value)} />
            </FormRow>
            <Checkbox checked={v.dated} onCheckedChange={(c) => set("dated", c)} label="Show the date of the last change"
              description="Shows Updated and the date above the heading. The date moves when the words on the page change." />
          </Panel>

          <Panel title="Menu and address" description="Where the page is listed, and its name there." bodyClassName="space-y-4">
            <FormRow label="Listed in" htmlFor="page-menu" error={errors.menu} help={MENU_HELP[v.menu]}>
              <Select id="page-menu" value={v.menu} onValueChange={(m) => { set("menu", m as PageMenu); clear("line"); }}
                options={PAGE_MENUS.map((m) => ({ value: m, label: PAGE_MENU_LABELS[m] }))} />
            </FormRow>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormRow label={<Counted text="Name" n={v.name.length} max={MAX.name} />} htmlFor="page-name" required error={errors.name}
                help="Also shown in the breadcrumbs above the heading.">
                <Input id="page-name" value={v.name} maxLength={MAX.name} placeholder={original?.name ?? "e.g. Wedding trips"}
                  onChange={(e) => { set("name", e.target.value); follow(e.target.value, v.heading); }} />
              </FormRow>
              <FormRow label={<Counted text="Line under the name" n={v.line.length} max={MAX.line} />} htmlFor="page-line" required={v.menu !== "none"} error={errors.line}
                help={v.menu === "none" ? "Shown when the page is in a menu." : "A few words on what the page covers."}>
                <Input id="page-line" value={v.line} maxLength={MAX.line} placeholder={original?.line ?? "e.g. Vehicles for the wedding party"} onChange={(e) => set("line", e.target.value)} />
              </FormRow>
            </div>
            {builtIn ? (
              <FormRow label="Address" help="Pages that came with the site keep their address. The booking form and other pages link to it.">
                <p className="flex h-[var(--ctl-h)] items-center rounded-[var(--ctl-r)] border border-line bg-surface px-3.5 text-[length:var(--ctl-fs)] text-ink/80">ttbooking.in/{slug}</p>
              </FormRow>
            ) : (
              <FormRow label="Address" htmlFor="page-address" required error={errors.address}
                help={slug ? "Changing it sends visitors from the old address to the new one." : "Lower-case words joined by hyphens. Filled in from the name."}>
                <div className={cn("flex h-[var(--ctl-h)] items-stretch overflow-hidden rounded-[var(--ctl-r)] border bg-white transition-colors hover:border-brand-300 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100", errors.address ? "border-red-400" : "border-line")}>
                  <span className="flex shrink-0 items-center border-r border-line bg-surface px-3 text-[length:var(--ctl-fs)] text-muted">ttbooking.in/</span>
                  <input
                    id="page-address"
                    value={v.address}
                    maxLength={MAX.address}
                    placeholder="wedding-trips"
                    className="min-w-0 flex-1 px-3 text-[length:var(--ctl-fs)] text-ink outline-none placeholder:text-muted/70"
                    onChange={(e) => { setAddressTouched(true); set("address", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-")); }}
                    onBlur={() => set("address", toSlug(v.address))}
                    aria-invalid={Boolean(errors.address)}
                  />
                </div>
              </FormRow>
            )}
          </Panel>

          <Panel title="Key facts" description="Up to 3 short facts beside the heading, each with an icon. For example Free, then Up to 48 hours before pickup."
            bodyClassName="space-y-3">
            {own.facts && <FollowsSettings what="These facts" />}
            <Rows id="page-facts" items={v.facts} onChange={(facts) => set("facts", facts)} noun="fact" error={errors.facts}
              render={(f, i, update) => (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[11rem_minmax(0,0.8fr)_minmax(0,1.2fr)]">
                  <FormRow label="Icon" htmlFor={`page-fact-${i}-icon`}>
                    <IconSelect id={`page-fact-${i}-icon`} value={f.icon} onChange={(icon) => update({ icon })} />
                  </FormRow>
                  <FormRow label="Fact" htmlFor={`page-fact-${i}`} error={errors[`facts.${i}.value`]}>
                    <Input id={`page-fact-${i}`} value={f.value} maxLength={40} placeholder="e.g. Free"
                      onChange={(e) => { update({ value: e.target.value }); clear(`facts.${i}.value`); }} />
                  </FormRow>
                  <FormRow label="Under the fact" htmlFor={`page-fact-${i}-label`} error={errors[`facts.${i}.label`]}>
                    <Input id={`page-fact-${i}-label`} value={f.label} maxLength={80} placeholder="e.g. Up to 48 hours before pickup"
                      onChange={(e) => { update({ label: e.target.value }); clear(`facts.${i}.label`); }} />
                  </FormRow>
                </div>
              )}
              add={v.facts.length < 3 ? () => set("facts", [...v.facts, { icon: "route", value: "", label: "", key: newKey() }]) : undefined}
            />
          </Panel>

          <Panel title="Content" description="The blocks show on the page in this order. Each heading starts a new part of the page, listed beside it under On this page.">
            <div id="page-blocks" className="space-y-4">
              {own.blocks && <FollowsSettings what="This content" />}
              <PageBlocksEditor
                blocks={v.blocks}
                onChange={(blocks) => { set("blocks", blocks); setBadBlock(null); }}
                newKey={newKey}
                links={links}
                error={errors.blocks}
                errorIndex={badBlock}
              />
              <Checkbox checked={v.numbered} onCheckedChange={(c) => set("numbered", c)} label="Number the headings"
                description="Puts 1, 2, 3 before each heading, as on the Terms & Conditions." />
            </div>
          </Panel>

          <Panel title="Questions" description="Shown at the end of the page, and sent to Google with the page." bodyClassName="space-y-4">
            {own.faqs && <FollowsSettings what="These questions" />}
            <FormRow label="Heading over the questions" htmlFor="page-faq-heading" error={errors.faqHeading} help="Leave it empty to show Frequently asked questions.">
              <Input id="page-faq-heading" value={v.faqHeading} maxLength={MAX.faqHeading} placeholder="e.g. Questions about fares" onChange={(e) => set("faqHeading", e.target.value)} />
            </FormRow>
            <Rows id="page-faqs" items={v.faqs} onChange={(faqs) => set("faqs", faqs)} noun="question" error={errors.faqs} icon={HelpCircle}
              title={(f) => f.question}
              render={(f, i, update) => (
                <div className="space-y-4">
                  <FormRow label="Question" htmlFor={`page-faq-${i}`} error={errors[`faqs.${i}.question`]}>
                    <Input id={`page-faq-${i}`} value={f.question} maxLength={200} placeholder="e.g. When does free cancellation end?"
                      onChange={(e) => { update({ question: e.target.value }); clear(`faqs.${i}.question`); }} />
                  </FormRow>
                  <FormRow label="Answer" htmlFor={`page-faq-${i}-answer`} error={errors[`faqs.${i}.answer`]}>
                    <InlineTextField id={`page-faq-${i}-answer`} label={`Answer ${i + 1}`} placeholder="A short, direct answer" value={f.answer} rows={3} links={links}
                      invalid={Boolean(errors[`faqs.${i}.answer`])} onChange={(answer) => { update({ answer }); clear(`faqs.${i}.answer`); }} />
                  </FormRow>
                </div>
              )}
              add={v.faqs.length < 30 ? () => set("faqs", [...v.faqs, { question: "", answer: "", key: newKey() }]) : undefined}
            />
          </Panel>

          <Panel title="Closing band" description="The dark band at the end of the page, with a button and your phone number." bodyClassName="space-y-4">
            <Checkbox checked={v.bandOn} onCheckedChange={(c) => { set("bandOn", c); if (!c) clear("band.heading", "band.text", "band.label", "band.href"); }}
              label="Show the band" description="Leave it off and the page ends with its questions." />
            {v.bandOn && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormRow label="Heading" htmlFor="page-band-heading" required error={errors["band.heading"]} wide>
                  <Input id="page-band-heading" value={v.band.heading} maxLength={100} placeholder="e.g. Need to change a booking?" onChange={(e) => setBand({ heading: e.target.value })} />
                </FormRow>
                <FormRow label="Text under the heading (optional)" htmlFor="page-band-text" error={errors["band.text"]} wide>
                  <Input id="page-band-text" value={v.band.text} maxLength={240} placeholder="e.g. Have your booking reference ready when you call." onChange={(e) => setBand({ text: e.target.value })} />
                </FormRow>
                <FormRow label="Button text" htmlFor="page-band-label" required error={errors["band.label"]}>
                  <Input id="page-band-label" value={v.band.label} maxLength={40} placeholder="e.g. Contact us" onChange={(e) => setBand({ label: e.target.value })} />
                </FormRow>
                <FormRow label="Button opens" htmlFor="page-band-href" required error={errors["band.href"]} help="Pick a page, or paste a full address starting with https://">
                  <Input id="page-band-href" value={v.band.href} maxLength={500} list="page-band-links" placeholder="/contact" onChange={(e) => setBand({ href: e.target.value })} />
                  <datalist id="page-band-links">{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>
                </FormRow>
              </div>
            )}
          </Panel>

          <Panel title="SEO" description="How the page shows in Google and when shared." bodyClassName="space-y-4">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink/75">Google preview</p>
              <div className="rounded-xl border border-line bg-white px-4 py-3">
                <p className="truncate text-[13px] text-[#4d5156]">ttbooking.in › {address}</p>
                <p className="truncate text-lg leading-snug text-[#1a0dab]">{title}</p>
                <p className={cn("line-clamp-2 text-[13px] leading-relaxed", description ? "text-[#4d5156]" : "text-muted italic")}>
                  {description || "No description yet. Google will pick text from the page."}
                </p>
              </div>
            </div>
            <FormRow label={<Counted text="SEO title" n={v.seoTitle.length} max={60} />} htmlFor="page-seo-title" error={errors.seoTitle}
              help="Shown in Google and the browser tab. Leave it empty to use the heading. Up to 60 characters shows in full.">
              <Input id="page-seo-title" value={v.seoTitle} maxLength={MAX.seoTitle} placeholder={v.heading || undefined} onChange={(e) => set("seoTitle", e.target.value)} />
            </FormRow>
            <FormRow label={<Counted text="Description" n={v.seoDescription.length} max={160} min={120} />} htmlFor="page-description" error={errors.seoDescription}
              help="Shown under the title in Google. Leave it empty to use the summary. Aim for 120 to 160 characters.">
              <Textarea id="page-description" value={v.seoDescription} maxLength={MAX.seoDescription} rows={3} placeholder={v.summary || undefined}
                onChange={(e) => set("seoDescription", e.target.value)} />
            </FormRow>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="On the website" description="Changes here as you type." bodyClassName="space-y-5">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink/75">{v.menu === "none" ? "Menus" : PAGE_MENU_LABELS[v.menu]}</p>
              {v.menu === "none" ? (
                <p className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs leading-relaxed text-muted">Not in a menu. Link to it from another page.</p>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{name}</span>
                    {v.line.trim() && <span className="block truncate text-xs text-muted">{v.line}</span>}
                  </span>
                  <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />
                </div>
              )}
            </div>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink/75">Top of the page</p>
              <div className="rounded-xl border border-line bg-surface px-4 py-4">
                <p className="truncate text-xs text-muted">Home › {name}</p>
                {eyebrow && <p className="mt-2 text-[11px] font-semibold tracking-wide text-brand-600 uppercase">{eyebrow}</p>}
                <p className="mt-1.5 text-lg leading-snug font-bold text-ink [overflow-wrap:anywhere]">{heading}</p>
                {summary && <p className="mt-1.5 text-sm leading-relaxed text-muted">{summary}</p>}
                {v.facts.some((f) => f.value.trim()) && (
                  <ul className="mt-3 space-y-2">
                    {v.facts.filter((f) => f.value.trim()).map((f) => {
                      const FactIcon = PAGE_ICON[f.icon];
                      return (
                        <li key={f.key} className="flex items-center gap-2.5 rounded-lg bg-white px-2.5 py-2 ring-1 ring-line">
                          <FactIcon className="size-4 shrink-0 text-brand-600" aria-hidden />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink">{plain(f.value)}</span>
                            {f.label.trim() && <span className="block truncate text-xs text-muted">{plain(f.label)}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </Panel>

          <TokensPanel tokens={tokens} />
        </div>
      </div>

      <ActionBar>
        {/* Phones: save state and the page link on top, the buttons underneath. Wider screens: one row. */}
        <div className={cn("order-last grid w-full gap-2 sm:order-none sm:flex sm:w-auto", builtIn ? "grid-cols-2" : "grid-cols-1")}>
          {builtIn && (
            <Button type="button" variant="outline" disabled={pending || isOriginal} onClick={restore}>Restore original text</Button>
          )}
          <Button type="submit" loading={pending} disabled={slug !== null && !dirty}>{slug ? "Save changes" : "Add page"}</Button>
        </div>
        <div className="flex w-full min-w-0 items-center justify-between gap-3 sm:contents">
          <SaveStatus dirty={dirty} msg={msg} isNew={!slug} />
          {slug && (
            <a href={`/${slug}`} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700 sm:ml-auto">
              View page <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </ActionBar>
    </form>
  );
}

/** A line over the facts, content or questions a built-in page came with: they change with the settings until edited. */
function FollowsSettings({ what }: { what: string }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-brand-50/60 px-3 py-2.5 text-xs leading-relaxed text-brand-900">
      <Sparkles className="mt-px size-3.5 shrink-0 text-brand-600" aria-hidden />
      <span>{what} came with the site and follow your settings, fleet and prices. Once you change and save them, they stay as you wrote them.</span>
    </p>
  );
}

/** Key facts and questions: numbered boxes that move up and down, with Add below. */
function Rows<T extends { key: number }>({ id, items, onChange, noun, render, add, error, icon: RowIcon, title }: {
  id: string;
  items: T[];
  onChange: (items: T[]) => void;
  noun: string;
  render: (item: T, index: number, update: (patch: Partial<T>) => void) => ReactNode;
  add?: () => void;
  error?: string;
  icon?: typeof HelpCircle;
  title?: (item: T) => string;
}) {
  const update = (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const label = noun[0]!.toUpperCase() + noun.slice(1);
  return (
    <div id={id} className="space-y-3">
      {items.map((item, i) => {
        const sub = title?.(item).trim();
        return (
          <div key={item.key} className="min-w-0 rounded-2xl border border-line bg-white">
            <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5 pr-1.5 pl-3 sm:pl-4">
              <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                <span className="w-5 shrink-0 text-xs font-medium text-muted tabular-nums">{i + 1}</span>
                {RowIcon && <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><RowIcon className="size-4" aria-hidden /></span>}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{label}</span>
                  {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
                </span>
              </div>
              <div className="ml-auto flex items-center">
                <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></IconButton>
                <IconButton label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown /></IconButton>
                <IconButton danger label={`Remove ${noun}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></IconButton>
              </div>
            </header>
            <div className="p-3 sm:p-4">{render(item, i, (patch) => update(i, patch))}</div>
          </div>
        );
      })}
      {error && <p className="text-xs font-medium text-red-600" role="alert">{error}</p>}
      {add && (
        <Button type="button" variant="outline" size="sm" className="bg-white" onClick={add}>
          <Plus aria-hidden /> Add {noun}
        </Button>
      )}
    </div>
  );
}

/** {phone} and the others, with today's value from Settings and a button to copy each. */
function TokensPanel({ tokens }: { tokens: TokenValues }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(text);
      setTimeout(() => setCopied((c) => (c === text ? null : c)), 1500);
    });
  };
  return (
    <Panel title="Your details in the text" description="Type these anywhere on the page. The page shows the value from Admin → Settings, so a change there reaches every page."
      bodyClassName="space-y-2">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {PAGE_TOKENS.map((t) => {
          const code = `{${t.key}}`;
          const value = tokens[t.key];
          return (
            <li key={t.key} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-xs font-semibold text-ink">{code}</span>
                <span className="block truncate text-xs text-muted" title={value || undefined}>{value || `No ${t.label.toLowerCase()} in Settings`}</span>
              </span>
              <button type="button" onClick={() => copy(code)} aria-label={`Copy ${code}`} title="Copy"
                className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink">
                {copied === code ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs leading-relaxed text-muted">
        Phone, WhatsApp and email become links. To link your own words, write them like [send a WhatsApp message]({"{whatsapp}"}).
      </p>
    </Panel>
  );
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
