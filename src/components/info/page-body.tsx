import Link from "next/link";
import { ArrowRight, ArrowUpRight, Info, Lightbulb, TriangleAlert } from "lucide-react";
import { InlineText } from "@/components/blog/inline-text";
import { SmartImage } from "@/components/site/smart-image";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { cn, slugify } from "@/lib/utils";
import { linkTarget, NOTE_LABELS } from "@/modules/cms/blog-blocks";
import { isWide, type PageBlock, type PageBlockOf } from "@/modules/content/page-blocks";
import { LivePart } from "./live-parts";
import { PAGE_ICON } from "./page-icons";
import { DetailTable, InfoBody, Steps, type InfoSection } from "./parts";

/*
 * A company or policy page's content. Blocks between two full-width parts become sections, each starting at a
 * heading, with "On this page" beside them as on the policies. Full-width parts (points and About Us' live parts) are
 * bands of their own.
 */

/** `fill` gives text with links (paragraphs, lists, steps); `plain` gives text without (headings, labels). */
interface Text { fill: (s: string) => string; plain: (s: string) => string }

const LINKS = "[&_a]:font-medium [&_a]:text-brand-600 [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-brand-700";

export function PageBody({ blocks, numbered, fill, plain }: { blocks: PageBlock[]; numbered: boolean } & Text) {
  // Each heading gets an address of its own, for the links in "On this page".
  const taken = new Set<string>();
  const idFor = (text: string) => {
    const base = slugify(plain(text)).replace(/^-+|-+$/g, "").slice(0, 60) || "part";
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
  };

  const runs: ({ wide: false; blocks: PageBlock[] } | { wide: true; block: PageBlock })[] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (isWide(block)) runs.push({ wide: true, block });
    else if (last && !last.wide) last.blocks.push(block);
    else runs.push({ wide: false, blocks: [block] });
  }

  return runs.map((run, i) => {
    if (run.wide) {
      const id = `band-${i}-h`;
      return run.block.type === "points"
        ? <PointsBand key={i} block={run.block} id={id} fill={fill} plain={plain} />
        : run.block.type === "live" ? <LivePart key={i} block={run.block} id={id} plain={plain} /> : null;
    }
    const sections: (InfoSection & { items: PageBlock[] })[] = [];
    for (const b of run.blocks) {
      if (b.type === "heading" && b.level === 2) {
        sections.push({ id: idFor(b.text), title: plain(b.text), body: null, items: [] });
        continue;
      }
      if (!sections.length) sections.push({ id: idFor("about-this-page"), body: null, items: [] });
      sections.at(-1)!.items.push(b);
    }
    return (
      <InfoBody key={i} numbered={numbered} sections={sections.map(({ items, ...s }) => ({
        ...s, body: items.map((b, j) => <ContentBlock key={j} block={b} fill={fill} plain={plain} />),
      }))} />
    );
  });
}

const NOTE = {
  tip: { icon: Lightbulb, box: "border-emerald-200 bg-emerald-50/60", mark: "text-emerald-600" },
  info: { icon: Info, box: "border-brand-100 bg-brand-50/60", mark: "text-brand-600" },
  warning: { icon: TriangleAlert, box: "border-amber-200 bg-amber-50/70", mark: "text-amber-600" },
} as const;

function ContentBlock({ block: b, fill, plain }: { block: PageBlock } & Text) {
  switch (b.type) {
    case "heading":
      return <h3 className="pt-2 font-sans text-lg font-semibold text-ink">{plain(b.text)}</h3>;
    case "paragraph":
      return <p className={LINKS}><InlineText text={fill(b.text)} /></p>;
    case "list": {
      const L = b.ordered ? "ol" : "ul";
      return (
        <L className={cn("max-w-[44rem] space-y-2 pl-5 marker:text-brand-600", b.ordered ? "list-decimal" : "list-disc", LINKS)}>
          {b.items.map((item, i) => <li key={i} className="pl-1"><InlineText text={fill(item)} /></li>)}
        </L>
      );
    }
    case "table":
      return <PageTable block={b} fill={fill} />;
    case "image":
      return (
        <figure className="max-w-[44rem]">
          <SmartImage src={b.src} alt={b.alt} width={1200} height={800} sizes="(min-width: 1024px) 704px, 100vw" className="h-auto w-full rounded-2xl" />
          {b.caption && <figcaption className="mt-2 text-sm text-muted">{b.caption}</figcaption>}
        </figure>
      );
    case "button": {
      const t = linkTarget(b.href);
      if (!t) return null;
      return (
        <p className="pt-2">
          <Button asChild size="lg">
            {t.internal
              ? <Link href={t.href}>{b.label} <ArrowRight aria-hidden /></Link>
              : <a href={t.href} {...(t.href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{b.label} <ArrowUpRight aria-hidden /></a>}
          </Button>
        </p>
      );
    }
    case "quote":
      return (
        <blockquote className="max-w-[44rem] border-l-4 border-brand-200 pl-5 text-ink">
          <p className={LINKS}><InlineText text={fill(b.text)} /></p>
          {b.cite && <footer className="mt-2 text-sm text-muted">{b.cite}</footer>}
        </blockquote>
      );
    case "note": {
      const tone = NOTE[b.tone];
      return (
        <aside role="note" className={cn("flex max-w-[44rem] gap-3 rounded-2xl border p-4 sm:p-5", tone.box)}>
          <tone.icon className={cn("mt-1 size-5 shrink-0", tone.mark)} aria-hidden />
          <div className="min-w-0">
            <p className="font-semibold text-ink">{b.title || NOTE_LABELS[b.tone]}</p>
            {b.text && <p className={cn("mt-1", LINKS)}><InlineText text={fill(b.text)} /></p>}
          </div>
        </aside>
      );
    }
    case "steps":
      return <Steps steps={b.items.map((s) => ({ title: plain(s.title), body: <span className={LINKS}><InlineText text={fill(s.text)} /></span> }))} />;
    case "live":
      return <LivePart block={b} plain={plain} />;
    default:
      return null;
  }
}

/** Two columns with headings as the policies' tables; anything else as a table of its own. One card per row on phones. */
function PageTable({ block: b, fill }: { block: PageBlockOf<"table">; fill: (s: string) => string }) {
  const cell = (s: string | undefined) => <InlineText text={fill(s ?? "")} />;
  if (b.columns.length === 2 && b.columns.every(Boolean) && b.rows.every((r) => r.length <= 2)) {
    return (
      <figure className="space-y-2">
        {b.caption && <figcaption className="text-sm font-semibold text-ink">{b.caption}</figcaption>}
        <DetailTable head={[b.columns[0]!, b.columns[1]!]} rows={b.rows.map((r) => ({ name: cell(r[0]), detail: <span className={LINKS}>{cell(r[1])}</span> }))} />
      </figure>
    );
  }
  return (
    <figure className="space-y-2">
      {b.caption && <figcaption className="text-sm font-semibold text-ink">{b.caption}</figcaption>}
      <div className="overflow-hidden rounded-3xl border border-line bg-white">
        <table className={cn("w-full text-left text-[15px] max-md:block", LINKS)}>
          {b.columns.some(Boolean) && (
            <thead className="bg-surface text-sm max-md:sr-only">
              <tr>{b.columns.map((c, i) => <th key={i} scope="col" className="px-6 py-3.5 font-semibold text-ink">{c}</th>)}</tr>
            </thead>
          )}
          <tbody className="divide-y divide-line max-md:block">
            {b.rows.map((r, i) => (
              <tr key={i} className="align-top max-md:block max-md:space-y-1 max-md:px-5 max-md:py-4">
                {r.map((c, j) => (
                  <td key={j} className={cn("max-md:block md:px-6 md:py-4", j === 0 ? "font-semibold text-ink" : "text-muted")}>
                    {j > 0 && b.columns[j] && <span className="font-medium text-ink md:hidden">{b.columns[j]}: </span>}
                    {cell(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Short points with icons across the page, as "What you can expect" on About Us. */
function PointsBand({ block: b, id, fill, plain }: { block: PageBlockOf<"points">; id: string } & Text) {
  return (
    <section className="section container-x" aria-labelledby={b.title ? id : undefined}>
      {b.title && <SectionHeading eyebrow={plain(b.eyebrow) || undefined} title={<span id={id}>{plain(b.title)}</span>} subtitle={plain(b.text) || undefined} />}
      <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2">
        {b.items.map((p, i) => {
          const Icon = PAGE_ICON[p.icon];
          return (
            <li key={i} className="flex gap-5 bg-white p-6 sm:p-8">
              <Icon className="size-6 shrink-0 text-brand-600" aria-hidden />
              <div>
                {p.title && <h3 className="text-lg font-bold text-ink">{plain(p.title)}</h3>}
                {p.text && <p className={cn("mt-1.5 leading-relaxed text-muted", LINKS)}><InlineText text={fill(p.text)} /></p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
