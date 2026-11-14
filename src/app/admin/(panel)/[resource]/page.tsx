import { notFound } from "next/navigation";
import { DataTable } from "@/components/admin/data-table";
import { listResource, relationOptions, type ListParams } from "@/modules/admin/data";
import { getResource } from "@/modules/admin/resources";

export default async function ResourceList({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<ListParams> }) {
  const [{ resource }, sp] = await Promise.all([params, searchParams]);
  const def = getResource(resource);
  if (!def) notFound();
  const [list, rel] = await Promise.all([listResource(def, sp), relationOptions(def.fields.filter((f) => def.columns.includes(f.name)))]);
  const labels = Object.fromEntries(Object.entries(rel).map(([k, v]) => [k, new Map(v.map((o) => [o.value, o.label]))]));
  return <DataTable def={def} {...list} params={sp} relationLabels={labels} basePath={`/admin/${def.key}`} />;
}
