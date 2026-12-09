import { notFound } from "next/navigation";
import { ClearOldLogs } from "@/components/admin/clear-old-logs";
import { DataTable } from "@/components/admin/data-table";
import { listResource, relationOptions, type ListParams } from "@/modules/admin/data";
import { getResource, resourcePerm } from "@/modules/admin/resources";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";

export default async function ResourceList({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<ListParams> }) {
  const [{ resource }, sp] = await Promise.all([params, searchParams]);
  const def = getResource(resource);
  if (!def) notFound();
  const admin = await requireAdmin(resourcePerm(def));
  const canDelete = Boolean(def.canDelete) && can(admin.role, def.deletePerm ?? resourcePerm(def));
  const [list, rel] = await Promise.all([listResource(def, sp), relationOptions(def.fields.filter((f) => def.columns.includes(f.name)))]);
  const labels = Object.fromEntries(Object.entries(rel).map(([k, v]) => [k, new Map(v.map((o) => [o.value, o.label]))]));
  // Logs grow with every email and change. The owner (the only one who sees them) can clear old entries to free space.
  const logs = def.key === "email-logs" || def.key === "audit-logs" ? def.key : null;
  return <DataTable def={def} {...list} params={sp} relationLabels={labels} basePath={`/admin/${def.key}`} actions={logs && <ClearOldLogs resourceKey={logs} />} canDelete={canDelete} />;
}
