import Link from "next/link";
import { notFound } from "next/navigation";
import { ResourceForm } from "@/components/admin/resource-form";
import { ResendButton } from "@/components/admin/booking-actions";
import { getRecord, relationOptions } from "@/modules/admin/data";
import { getResource } from "@/modules/admin/resources";
import { istDate } from "@/lib/utils";

const DEFAULTS: Record<string, unknown> = {
  is_active: false, is_published: false, is_enabled: true, robots_index: true, robots_follow: true, show_in_directory: true,
  status: "draft", availability: "available", is_ac: true, permanent: true, source: "direct", kind: "percent", direction: "pickup",
  sort_order: 0, tax_percent: 5, width: 1200, height: 800, city: "Bengaluru", min_fare: 0,
};

export default async function ResourceEdit({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const def = getResource(resource);
  if (!def) notFound();
  const isNew = id === "new";
  if (isNew && (def.canCreate === false || def.readOnly)) notFound();
  const record = isNew ? null : await getRecord(def, id);
  if (!isNew && !record) notFound();
  const options = await relationOptions(def.fields);

  const initial = record ?? Object.fromEntries(def.fields.map((f) => [f.name, f.name === "effective_from" ? istDate(new Date()) : def.defaults?.[f.name] ?? DEFAULTS[f.name] ?? (["tags", "multiselect", "multirelation"].includes(f.type) ? [] : f.type === "boolean" ? false : "")]));
  return (
    <div className="max-w-5xl space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/admin/${def.key}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← {def.title}</Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{isNew ? `New ${def.singular.toLowerCase()}` : String(record?.title ?? record?.name ?? record?.label ?? record?.question ?? def.singular)}</h1>
        </div>
        {def.key === "email-logs" && record && <ResendButton emailId={id} />}
      </div>
      <ResourceForm resourceKey={def.key} id={isNew ? null : id} fields={def.fields} initial={initial} options={options} canDelete={def.canDelete} readOnly={def.readOnly} />
    </div>
  );
}
