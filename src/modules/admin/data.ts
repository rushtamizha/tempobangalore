import "server-only";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { inScope, resourcePerm, type FieldDef, type ResourceDef } from "./resources";

export const PAGE_SIZE = 25;

export interface ListParams {
  q?: string;
  sort?: string;
  dir?: string;
  page?: string;
  from?: string;
  to?: string;
  [filter: string]: string | undefined;
}

/** Escape user search text for PostgREST ilike/or() filters. */
export const escapeSearch = (q: string) => q.replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[,()."']/g, " ").trim().slice(0, 80);

export async function listResource(def: ResourceDef, p: ListParams, opts: { all?: boolean } = {}) {
  await requireAdmin(resourcePerm(def));
  const db = serviceClient();
  const cols = def.fields.map((f) => f.name);
  const sortable = new Set([...cols, "created_at", "updated_at"]);
  const sort = p.sort && sortable.has(p.sort) ? p.sort : def.defaultSort.column;
  const ascending = p.dir ? p.dir === "asc" : def.defaultSort.ascending;
  const page = Math.max(1, Number(p.page) || 1);

  let q = db.from(def.table).select("*", { count: "exact" }).order(sort, { ascending, nullsFirst: false });
  if (def.exclude) q = q.neq(def.exclude.column, def.exclude.value);
  if (def.scope) q = def.scope.is === "null" ? q.is(def.scope.column, null) : q.not(def.scope.column, "is", null);
  const term = p.q ? escapeSearch(p.q) : "";
  if (term && def.searchable.length) q = q.or(def.searchable.map((c) => `${c}.ilike.%${term}%`).join(","));
  for (const f of def.filters ?? []) {
    const v = p[`f_${f.name}`];
    if (v && f.options.some((o) => o.value === v)) q = q.eq(f.name, v);
  }
  if (def.dateField) {
    if (p.from && /^\d{4}-\d{2}-\d{2}$/.test(p.from)) q = q.gte(def.dateField, `${p.from}T00:00:00+05:30`);
    if (p.to && /^\d{4}-\d{2}-\d{2}$/.test(p.to)) q = q.lte(def.dateField, `${p.to}T23:59:59+05:30`);
  }
  if (!opts.all) q = q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  else q = q.limit(10_000);
  const { data, count, error } = await q;
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as Record<string, unknown>[], count: count ?? 0, page, sort, ascending };
}

export async function getRecord(def: ResourceDef, id: string) {
  await requireAdmin(resourcePerm(def));
  if (!/^[0-9a-f-]{36}$|^\d+$/i.test(id)) return null;
  const { data } = await serviceClient().from(def.table).select("*").eq("id", id).maybeSingle();
  return inScope(def, data) ? (data as Record<string, unknown>) : null;
}

/** Load option lists for relation fields, and label maps for list columns. */
export async function relationOptions(fields: FieldDef[]) {
  const db = serviceClient();
  const out: Record<string, { value: string; label: string }[]> = {};
  await Promise.all(
    fields.filter((f) => f.relation).map(async (f) => {
      const { data } = await db.from(f.relation!.table).select(`id, ${f.relation!.label}`).order(f.relation!.label).limit(1000);
      out[f.name] = ((data ?? []) as unknown as Record<string, string>[]).map((r) => ({ value: r.id!, label: String(r[f.relation!.label] ?? r.id) }));
    }),
  );
  return out;
}

export function toCsv(def: ResourceDef, rows: Record<string, unknown>[]) {
  const cols = ["id", ...def.fields.map((f) => f.name), "created_at"].filter((c, i, a) => a.indexOf(c) === i);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}
