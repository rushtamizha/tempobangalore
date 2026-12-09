import { notFound } from "next/navigation";
import { ResourceForm } from "@/components/admin/resource-form";
import { ResendButton } from "@/components/admin/booking-actions";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { deleteRecord } from "@/modules/admin/actions";
import { getRecord, relationOptions } from "@/modules/admin/data";
import { DELETE_CHECKS } from "@/modules/admin/in-use";
import { getResource, type ResourceDef } from "@/modules/admin/resources";
import { formatDateTime, istDate } from "@/lib/utils";
import { statusTone } from "@/components/admin/status-tone";
import { lowerNoun, RecordHeader } from "@/components/admin/ui";

const DEFAULTS: Record<string, unknown> = {
  is_active: false, is_published: false, is_enabled: true, robots_index: true, robots_follow: true, show_in_directory: true,
  status: "draft", availability: "available", is_ac: true, permanent: true, source: "direct", kind: "percent", direction: "pickup",
  sort_order: 0, tax_percent: 5, width: 1200, height: 800, city: "Bengaluru", min_fare: 0,
};

/** The record's on/off or status field as the header badge, like a booking's status. */
function recordStatus(def: ResourceDef, r: Record<string, unknown> | null) {
  if (!r) return undefined;
  const flag = (on: unknown, yes: string, no: string) => ({ tone: on ? ("green" as const) : ("slate" as const), label: on ? yes : no });
  if (typeof r.is_active === "boolean") return flag(r.is_active, "Active", "Not active");
  if (typeof r.is_published === "boolean") return flag(r.is_published, "Published", "Hidden");
  if (typeof r.is_enabled === "boolean") return flag(r.is_enabled, "On", "Off");
  const f = def.fields.find((x) => x.name === "status" && x.type === "select");
  if (f && r.status) return { tone: statusTone(String(r.status)), label: f.options?.find((o) => o.value === r.status)?.label ?? String(r.status) };
  return undefined;
}

export default async function ResourceEdit({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const def = getResource(resource);
  if (!def) notFound();
  const isNew = id === "new";
  if (isNew && (def.canCreate === false || def.readOnly)) notFound();
  const record = isNew ? null : await getRecord(def, id);
  if (!isNew && !record) notFound();
  // What else a delete takes with it (or leaves without a link), for the delete pop-up.
  const impact = !isNew && def.canDelete ? DELETE_CHECKS[def.key]?.impact : undefined;
  const [options, deleteNote] = await Promise.all([relationOptions(def.fields), impact ? impact(id) : Promise.resolve(null)]);

  const initial = record ?? Object.fromEntries(def.fields.map((f) => [f.name, f.name === "effective_from" ? istDate(new Date()) : def.defaults?.[f.name] ?? DEFAULTS[f.name] ?? (["tags", "multiselect", "multirelation"].includes(f.type) ? [] : f.type === "boolean" ? false : "")]));
  const title = isNew ? `New ${lowerNoun(def.singular)}` : String(record?.title ?? record?.name ?? record?.full_name ?? record?.label ?? record?.question ?? def.singular);
  const changed = record?.updated_at ?? record?.created_at;
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: `/admin/${def.key}`, label: def.title }} title={title} status={recordStatus(def, record)}
        subtitle={isNew || !changed ? def.description : `Last changed ${formatDateTime(String(changed))}`}
        actions={record && (def.key === "email-logs" || (def.readOnly && def.canDelete)) ? <>
          {def.key === "email-logs" && <ResendButton emailId={id} />}
          {/* A read-only record has no Save bar, so its Delete sits in the header. */}
          {def.readOnly && def.canDelete && (
            <DeleteRecord noun={lowerNoun(def.singular)} name={`this ${lowerNoun(def.singular)}`} action={deleteRecord.bind(null, def.key, id)} doneHref={`/admin/${def.key}`}
              description={def.key === "email-logs" ? `It leaves ${def.title}. A sent email stays in the inbox it went to.` : `It leaves ${def.title}.`} />
          )}
        </> : undefined} />
      <ResourceForm resourceKey={def.key} id={isNew ? null : id} fields={def.fields} initial={initial} options={options} canDelete={def.canDelete} readOnly={def.readOnly} singular={def.singular} deleteNote={deleteNote} />
    </div>
  );
}
