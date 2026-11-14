import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Inbox, Plus, RotateCcw, Search } from "lucide-react";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { PageTitle } from "@/components/admin/ui";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/misc";
import { formatDateTime, formatINR } from "@/lib/utils";
import { PAGE_SIZE, type ListParams } from "@/modules/admin/data";
import type { FieldDef, ResourceDef } from "@/modules/admin/resources";

export function formatCell(f: FieldDef | undefined, v: unknown, labels?: Map<string, string>) {
  if (v === null || v === undefined || v === "") return <span className="text-muted">—</span>;
  if (!f) return String(v);
  switch (f.type) {
    case "boolean": return v ? <Badge tone="green">Yes</Badge> : <Badge tone="slate">No</Badge>;
    case "money": return formatINR(Number(v));
    case "datetime": return formatDateTime(String(v));
    case "relation": return labels?.get(String(v)) ?? String(v).slice(0, 8);
    case "tags": case "multiselect": return (v as string[]).join(", ");
    case "select": {
      const label = f.options?.find((o) => o.value === v)?.label ?? String(v);
      const tone = /publish|active|available|sent|confirmed|subscribed|converted/i.test(String(v)) ? "green" : /draft|new|queued|pending|enquiry/i.test(String(v)) ? "brand" : /fail|dead|hidden|spam|cancel/i.test(String(v)) ? "red" : "slate";
      return <Badge tone={tone}>{label}</Badge>;
    }
    case "json": return <code className="text-xs">{JSON.stringify(v).slice(0, 60)}</code>;
    default: return String(v).slice(0, 80);
  }
}

export function DataTable({ def, rows, count, page, sort, ascending, params, relationLabels, basePath }: {
  def: ResourceDef; rows: Record<string, unknown>[]; count: number; page: number; sort: string; ascending: boolean;
  params: ListParams; relationLabels: Record<string, Map<string, string>>; basePath: string;
}) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const qs = (over: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...over })) if (v) u.set(k, v);
    return `?${u}`;
  };
  const fieldOf = (c: string) => def.fields.find((f) => f.name === c) ?? (c.endsWith("_at") ? ({ name: c, label: c === "updated_at" ? "Updated" : "Created", type: "datetime" } as FieldDef) : undefined);
  const activeFilters = Object.entries(params).filter(([k, v]) => v && (k.startsWith("f_") || k === "from" || k === "to")).length;

  return (
    <div>
      <PageTitle
        title={def.title}
        count={count}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><a href={`/api/admin/export/${def.key}${qs({ page: undefined })}`}><Download aria-hidden /> Export</a></Button>
            {def.canCreate !== false && !def.readOnly && <Button asChild size="sm" className="h-10 rounded-xl bg-ink hover:bg-ink/90"><Link href={`${basePath}/new`}><Plus aria-hidden /> New {def.singular.toLowerCase()}</Link></Button>}
          </>
        }
      />
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
      <AdminFilterBar
        id={`filters-${def.key}`}
        activeCount={activeFilters}
        search={
          <label className="relative sm:min-w-56 sm:flex-1">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" defaultValue={params.q} placeholder={`Search ${def.searchable.map((c) => fieldOf(c)?.label.toLowerCase() ?? c.replace(/_/g, " ")).join(", ") || "…"}`} className="h-10 rounded-xl bg-surface/60 pl-9" />
          </label>
        }
        filters={def.filters?.length || def.dateField ? (
          <>
            {def.filters?.map((f) => (
              <div key={f.name} className="min-w-0 sm:w-44">
                <Select size="sm" name={`f_${f.name}`} aria-label={f.label} defaultValue={params[`f_${f.name}`] ?? ""}
                  options={[{ value: "", label: `${f.label}: All` }, ...f.options]} />
              </div>
            ))}
            {def.dateField && (
              <>
                <div className="min-w-0 sm:w-44"><DatePicker name="from" defaultValue={params.from} aria-label="From date" placeholder="From date" /></div>
                <div className="min-w-0 sm:w-44"><DatePicker name="to" defaultValue={params.to} aria-label="To date" placeholder="To date" /></div>
              </>
            )}
          </>
        ) : undefined}
        actions={
          <>
            <FilterSubmitButton size="sm" className="h-10 rounded-xl">Apply</FilterSubmitButton>
            <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white text-muted"><Link href={basePath}><RotateCcw aria-hidden /> Reset</Link></Button>
          </>
        }
      />

      {/* Phones: one card per record (first column is the title and opens it). */}
      <ul className="divide-y divide-line/70 md:hidden">
        {rows.map((r) => {
          const [first, ...rest] = def.columns;
          return (
            <li key={String(r.id)} className="relative px-4 py-3.5 transition-colors hover:bg-brand-50/40">
              {first && (
                <Link href={`${basePath}/${r.id}`} className="font-semibold text-brand-700 after:absolute after:inset-0">
                  {formatCell(fieldOf(first), r[first], relationLabels[first])}
                </Link>
              )}
              <dl className="mt-2 grid grid-cols-1 gap-1.5 text-sm">
                {rest.map((c) => (
                  <div key={c} className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-xs leading-5 text-muted">{fieldOf(c)?.label ?? c}</dt>
                    <dd className="min-w-0 text-right text-ink/85 [overflow-wrap:anywhere]">{formatCell(fieldOf(c), r[c], relationLabels[c])}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
        {!rows.length && (
          <li className="px-4 py-14 text-center">
            <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><Inbox className="size-5 text-muted" aria-hidden /></span>
            <p className="font-semibold text-ink">No records found</p>
            <p className="mt-1 text-sm text-muted">{params.q || activeFilters ? "Try clearing the search or filters." : `Create your first ${def.singular.toLowerCase()} to get started.`}</p>
          </li>
        )}
      </ul>

      {/* Tablets and up: the sortable table. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface/70 text-left text-xs text-muted">
            <tr>
              {def.columns.map((c) => {
                const active = sort === c;
                return (
                  <th key={c} scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap sm:px-4 sm:py-3">
                    <Link href={qs({ sort: c, dir: active && ascending ? "desc" : "asc", page: undefined })} className={`group inline-flex items-center gap-1 hover:text-ink ${active ? "text-ink" : ""}`}>
                      {fieldOf(c)?.label ?? c}{active ? (ascending ? <ArrowUp className="size-3" aria-label="ascending" /> : <ArrowDown className="size-3" aria-label="descending" />) : <ArrowUpDown className="size-3 opacity-0 group-hover:opacity-50" aria-hidden />}
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.map((r) => (
              <tr key={String(r.id)} className="transition-colors hover:bg-brand-50/40">
                {def.columns.map((c, i) => (
                  <td key={c} className="px-3 py-3 text-ink/85 sm:px-4 sm:py-3.5">
                    {i === 0 ? <Link href={`${basePath}/${r.id}`} className="font-semibold text-brand-700 hover:underline">{formatCell(fieldOf(c), r[c], relationLabels[c])}</Link> : formatCell(fieldOf(c), r[c], relationLabels[c])}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={def.columns.length} className="px-4 py-16 text-center">
                <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><Inbox className="size-5 text-muted" aria-hidden /></span>
                <p className="font-semibold text-ink">No records found</p>
                <p className="mt-1 text-sm text-muted">{params.q || Object.keys(params).some((k) => k.startsWith("f_")) ? "Try clearing the search or filters." : `Create your first ${def.singular.toLowerCase()} to get started.`}</p>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-line/80 px-4 py-3 text-sm">
        <span className="text-muted">
          {count ? <>Showing <strong className="text-ink tabular-nums">{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, count)}</strong> of <strong className="text-ink tabular-nums">{count.toLocaleString("en-IN")}</strong></> : "No results"}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <PageLink href={qs({ page: String(page - 1) })} disabled={page <= 1} label="Previous page"><ChevronLeft className="size-4" /></PageLink>
            {pageNumbers(page, pages).map((n, i) => n === 0
              ? <span key={`gap-${i}`} className="px-1 text-muted">…</span>
              : <PageLink key={n} href={qs({ page: String(n) })} active={n === page} label={`Page ${n}`}>{n}</PageLink>)}
            <PageLink href={qs({ page: String(page + 1) })} disabled={page >= pages} label="Next page"><ChevronRight className="size-4" /></PageLink>
          </div>
        )}
      </nav>
      </div>
    </div>
  );
}

function pageNumbers(page: number, pages: number): number[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i && n - sorted[i - 1]! > 1 ? [0, n] : [n]));
}

function PageLink({ href, children, active, disabled, label }: { href: string; children: React.ReactNode; active?: boolean; disabled?: boolean; label: string }) {
  const cls = `grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-medium tabular-nums ${active ? "bg-ink text-white" : "text-ink/70 hover:bg-surface"}`;
  return disabled
    ? <span className={`${cls} opacity-40`} aria-disabled="true" aria-label={label}>{children}</span>
    : <Link href={href} className={cls} aria-label={label} aria-current={active ? "page" : undefined}>{children}</Link>;
}
