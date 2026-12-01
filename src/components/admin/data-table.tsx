import Link from "next/link";
import { Fragment } from "react";
import { Download, Plus, RotateCcw, Search } from "lucide-react";
import { AdminFilterBar } from "@/components/admin/filter-bar";
import { Pager } from "@/components/admin/list-ui";
import { ResourceRows, type ResourceHeader, type ResourceRow } from "@/components/admin/resource-rows";
import { PageTitle } from "@/components/admin/ui";
import { FilterSubmitButton } from "@/components/ui/pending-buttons";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "./status-tone";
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
      return <Badge tone={statusTone(String(v))}>{label}</Badge>;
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

  const headers: ResourceHeader[] = def.columns.map((c) => ({
    label: fieldOf(c)?.label ?? c, href: qs({ sort: c, dir: sort === c && ascending ? "desc" : "asc", page: undefined }), active: sort === c, ascending,
  }));
  const detailFields = def.fields.filter((f) => f.type !== "json");
  const listRows: ResourceRow[] = rows.map((r) => {
    const first = def.columns[0]!;
    const raw = r[first];
    const titleText = fieldOf(first)?.type === "relation" ? relationLabels[first]?.get(String(raw)) ?? String(raw ?? "") : String(raw ?? "—");
    return {
      id: String(r.id), href: `${basePath}/${r.id}`, titleText, title: formatCell(fieldOf(first), raw, relationLabels[first]),
      phone: typeof r.phone === "string" && r.phone ? r.phone : undefined,
      // Keyed: this array of elements is handed to a client component, which renders it as a list.
      cells: def.columns.slice(1).map((c) => <Fragment key={c}>{formatCell(fieldOf(c), r[c], relationLabels[c])}</Fragment>),
      details: detailFields.map((f) => {
        const v = r[f.name];
        return { label: f.label, value: v === null || v === undefined || v === "" ? null : f.type === "textarea" ? String(v) : formatCell(f, v, relationLabels[f.name]) };
      }),
    };
  });

  return (
    <div>
      <PageTitle
        title={def.title}
        count={count}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><a href={`/api/admin/export/${def.key}${qs({ page: undefined })}`}><Download aria-hidden /> Export</a></Button>
            {def.canCreate !== false && !def.readOnly && <Button asChild size="sm" className="h-10 rounded-xl"><Link href={`${basePath}/new`}><Plus aria-hidden /> New {def.singular.toLowerCase()}</Link></Button>}
          </>
        }
      />
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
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

      <ResourceRows rows={listRows} headers={headers} singular={def.singular} avatars={/name/.test(def.columns[0] ?? "")}
        empty={<><p className="font-semibold text-ink">No records found</p><p className="mt-1 text-sm text-muted">{params.q || activeFilters ? "Try clearing the search or filters." : `Create your first ${def.singular.toLowerCase()} to get started.`}</p></>} />
      <Pager page={page} pages={pages} total={count} params={params} base={basePath} />
      </div>
    </div>
  );
}
