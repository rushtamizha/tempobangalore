import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Check, FileText, Plus, type LucideIcon } from "lucide-react";
import { TableOfContents } from "@/components/blog/post-parts";
import { Breadcrumbs } from "@/components/cms/page-view";
import { LINK_ICONS } from "@/components/site/link-icons";
import { Keywords } from "@/components/ui/keywords";
import { cn } from "@/lib/utils";
import { breadcrumbJsonLd, JsonLd } from "@/modules/cms/seo";
import { getSiteLinks } from "@/modules/content/site-pages-server";

/*
 * The pieces About, Contact and the four policies are built from, so all six look and read alike: a header with the
 * facts people look for first, sections with a list of contents beside them, questions, and links to the other pages.
 */

export interface Fact { icon: LucideIcon; value: ReactNode; label: string }

/** The header of the page, and the white strip of key facts that overlaps its lower edge. */
export function InfoHero({ path, name, eyebrow, title, lead, facts = [], overlap = facts.length > 0 }: {
  path: string; /** The page's name in the breadcrumbs. */ name: string; /** The small line above the heading; empty for none. */ eyebrow: string; title: string; lead: string; facts?: Fact[];
  /** Leaves room at the bottom for cards of the page's own that overlap the header. */
  overlap?: boolean;
}) {
  const crumbs = [{ name: "Home", path: "/" }, { name, path }];
  return (
    <>
      <header className="page-hero">
        <div className={cn("container-x pt-10 sm:pt-14", overlap ? "pb-24 sm:pb-28" : "pb-12 sm:pb-16")}>
          <Breadcrumbs items={crumbs} />
          {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
          <h1 className="max-w-4xl text-3xl leading-tight font-extrabold sm:text-5xl"><Keywords text={title} /></h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{lead}</p>
        </div>
      </header>
      {facts.length > 0 && (
        <div className="container-x relative z-10 -mt-14 sm:-mt-16">
          <dl className="grid grid-cols-1 divide-y divide-line rounded-3xl border border-line bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
            {facts.map(({ icon: Icon, value, label }) => (
              <div key={label} className="flex items-center gap-4 p-5 sm:p-6">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Icon className="size-[22px]" aria-hidden /></span>
                <div className="flex min-w-0 flex-col">
                  <dt className="order-last mt-0.5 text-sm leading-snug text-muted">{label}</dt>
                  <dd className="font-display text-lg leading-snug font-bold text-ink sm:text-xl">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      )}
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </>
  );
}

/** A part of a page. Text before the first heading is a part without a title, left out of "On this page". */
export interface InfoSection { id: string; title?: string; body: ReactNode }

/** The sections of a policy, with "On this page" beside them on wide screens when there are two or more. */
export function InfoBody({ sections, numbered }: { sections: InfoSection[]; numbered?: boolean }) {
  let n = 0;
  const list = sections.map((s) => ({ ...s, title: s.title && numbered ? `${++n}. ${s.title}` : s.title }));
  const titled = list.filter((s): s is typeof s & { title: string } => Boolean(s.title));
  const contents = titled.length > 1;
  return (
    <div className={cn("container-x grid gap-10 py-12 sm:py-16", contents && "lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-14 xl:gap-20")}>
      {contents && (
        <aside className="hidden lg:block">
          <div className="sticky top-24"><TableOfContents items={titled.map((s) => ({ id: s.id, text: s.title, level: 2 }))} /></div>
        </aside>
      )}
      <div className={cn("min-w-0", numbered ? "space-y-10 sm:space-y-12" : "space-y-14 sm:space-y-16")}>
        {list.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={s.title ? `${s.id}-h` : undefined} className="scroll-mt-24">
            {s.title && <h2 id={`${s.id}-h`} className={cn("font-bold text-ink", numbered ? "text-xl sm:text-2xl" : "text-2xl sm:text-[1.75rem]")}>{s.title}</h2>}
            <div className={cn("space-y-4 text-[1.0625rem] leading-relaxed text-ink/80 [&>p]:max-w-[44rem]", s.title && "mt-3")}>{s.body}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

const textLink = "font-medium text-brand-600 underline underline-offset-4 hover:text-brand-700";

/** A link inside a sentence. Phone, email and other sites open with a plain link. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("/")) return <Link href={href} className={textLink}>{children}</Link>;
  return <a href={href} className={textLink} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{children}</a>;
}

/** What happens first, next and last. */
export function Steps({ steps }: { steps: { title: string; body: ReactNode }[] }) {
  return (
    <ol className={cn("grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-line bg-line", steps.length % 2 ? "md:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4")}>
      {steps.map((s, i) => (
        <li key={i} className="flex gap-4 bg-white p-5 sm:block sm:p-6">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 tabular-nums" aria-hidden>{i + 1}</span>
          <div className="sm:mt-4">
            <h3 className="font-sans text-base font-semibold text-ink">{s.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Two columns of details side by side on a wide screen; one card per row below `md`. */
export function DetailTable({ head, rows }: { head: [string, string]; rows: { name: ReactNode; detail: ReactNode }[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white">
      <table className="w-full text-left text-[15px] max-md:block">
        <thead className="bg-surface text-sm max-md:sr-only">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-6 py-3.5 font-semibold text-ink">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line max-md:block">
          {rows.map((r, i) => (
            <tr key={i} className="align-top max-md:block max-md:px-5 max-md:py-4">
              <th scope="row" className="font-semibold text-ink max-md:block md:w-[38%] md:px-6 md:py-4">{r.name}</th>
              <td className="text-muted max-md:mt-1 max-md:block md:px-6 md:py-4">{r.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What is in the fare beside what is paid on top of it. */
export function InAndOut({ inside, outside }: { inside: { name: string; note?: string }[]; outside: { name: string; note?: string }[] }) {
  const lists = [
    { title: "In the fare", items: inside, icon: Check, tone: "bg-emerald-50 text-emerald-600" },
    { title: "Paid on top", items: outside, icon: Plus, tone: "bg-amber-50 text-amber-700" },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {lists.map(({ title, items, icon: Icon, tone }) => (
        <section key={title} className="rounded-3xl border border-line bg-white p-5 sm:p-6" aria-label={title}>
          <h3 className="font-sans text-base font-semibold text-ink">{title}</h3>
          <ul className="mt-4 space-y-3.5">
            {items.map((x) => (
              <li key={x.name} className="flex gap-3">
                <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", tone)}><Icon className="size-3.5" strokeWidth={2.5} aria-hidden /></span>
                <span className="text-[15px] leading-snug">
                  <span className="font-medium text-ink">{x.name}</span>
                  {x.note && <span className="mt-0.5 block text-sm leading-relaxed text-muted">{x.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Cards to the policies, without the one on screen, with the names saved in Admin → Content → Company & policy pages. */
export async function PolicyLinks({ current, heading = "Other policies" }: { current?: string; heading?: string }) {
  const links = (await getSiteLinks()).policies.filter((l) => l.href !== current);
  return (
    <section className="container-x pb-6" aria-labelledby="policies-h">
      <h2 id="policies-h" className="mb-5 text-2xl font-bold text-ink">{heading}</h2>
      <ul className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2", links.length > 3 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
        {links.map(({ href, label, hint }) => {
          const Icon = LINK_ICONS[href] ?? FileText;
          return (
            <li key={href}>
              <Link href={href} className="group flex h-full items-center gap-4 rounded-3xl border border-line bg-white p-5 transition-colors hover:border-brand-200 hover:bg-brand-50/50">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">{label}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted">{hint}</span>
                </span>
                <ArrowUpRight className="size-4 shrink-0 text-muted transition-transform duration-300 group-hover:rotate-45 group-hover:text-brand-600" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
