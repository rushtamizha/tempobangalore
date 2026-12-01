import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftEditor, IssuedActions } from "@/components/admin/crm/document-editor";
import { Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "@/components/admin/status-tone";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { computeTotals, type DocData } from "@/modules/crm/documents/model";
import { DOC_KIND_LABEL, rupees } from "@/modules/crm/shared";

export const metadata = { title: "Document" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin("crm");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const { data: d } = await db.from("documents").select("*, booking:bookings(id, reference, guest_name, is_test)").eq("id", id).maybeSingle();
  if (!d) notFound();
  // Separate queries for the parent invoice and its notes: an embedded self-reference is ambiguous in PostgREST.
  const [{ data: parent }, { data: children }] = await Promise.all([
    d.parent_id ? db.from("documents").select("id, number").eq("id", d.parent_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("documents").select("id, kind, number, status, total").eq("parent_id", id).order("created_at"),
  ]);
  const data = d.data as DocData;
  const label = DOC_KIND_LABEL[d.kind] ?? "Document";
  const canBilling = can(admin.role, "billing");
  const t = computeTotals(data.lines, data.discount, data.tax);
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <div>
        <Link href={`/admin/bookings/${d.booking.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Booking {d.booking.reference}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{label} {d.number ?? ""}</h1>
          <Badge tone={statusTone(d.status)}>{d.status === "issued" ? "Issued" : d.status === "draft" ? "Draft" : "Cancelled"}</Badge>
          {d.booking.is_test && <Badge tone="amber">Test</Badge>}
        </div>
        <p className="mt-1 text-sm text-muted">
          For {data.customer.company || data.customer.name}{parent ? <> · against <Link href={`/admin/invoices/${parent.id}`} className="text-brand-700">{parent.number}</Link></> : null}
          {d.issued_at ? ` · issued ${formatDateTime(d.issued_at)} by ${d.issued_by}` : ""}
        </p>
      </div>

      {d.status === "draft" ? (
        <DraftEditor id={d.id} bookingId={d.booking.id} kindLabel={label} canBilling={canBilling}
          tax={{ registered: data.tax.registered, rate: data.tax.rate, intraState: data.tax.intraState }}
          initial={{
            docDate: d.doc_date, discount: Number(data.discount ?? 0), notes: (data.notes ?? []).join("\n"),
            lines: data.lines.map((l) => ({ label: l.label, detail: l.detail ?? "", qty: l.qty ?? null, rate: l.rate ?? null, amount: Number(l.amount) })),
          }} />
      ) : (
        <>
          <IssuedActions id={d.id} kind={d.kind} status={d.status} canBilling={canBilling} />
          <Panel title="What it says" description={d.status === "cancelled" ? `Cancelled: ${d.cancel_reason}` : "Locked. Corrections go through credit or debit notes."}>
            <ul className="divide-y divide-line/70 text-sm">
              {data.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 py-2"><span className="min-w-0 [overflow-wrap:anywhere]">{l.label}{l.detail ? <span className="block text-xs text-muted">{l.detail}</span> : null}</span><span className="tabular-nums">{rupees(l.amount)}</span></li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              {t.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd>− {rupees(t.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">Before GST</dt><dd className="tabular-nums">{rupees(t.taxable)}</dd></div>
              {t.cgst > 0 && <div className="flex justify-between"><dt className="text-muted">CGST + SGST</dt><dd className="tabular-nums">{rupees(t.cgst + t.sgst)}</dd></div>}
              {t.igst > 0 && <div className="flex justify-between"><dt className="text-muted">IGST</dt><dd className="tabular-nums">{rupees(t.igst)}</dd></div>}
              <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{rupees(t.total)}</dd></div>
            </dl>
          </Panel>
        </>
      )}

      {(children ?? []).length > 0 && (
        <Panel title="Notes against this invoice">
          <ul className="divide-y divide-line/70 text-sm">
            {(children ?? []).map((c) => (
              <li key={c.id} className="flex justify-between gap-3 py-2">
                <Link href={`/admin/invoices/${c.id}`} className="text-brand-700">{DOC_KIND_LABEL[c.kind]} {c.number ?? "(draft)"}</Link>
                <span className="tabular-nums">{c.kind === "credit_note" ? "− " : ""}{rupees(c.total)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
