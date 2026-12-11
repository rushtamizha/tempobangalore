import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { DraftEditor, IssuedActions } from "@/components/admin/crm/document-editor";
import { Panel, RecordHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "@/components/admin/status-tone";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { deleteDocumentAction } from "@/modules/crm/actions/documents";
import { computeTotals, type DocData } from "@/modules/crm/documents/model";
import { getBillingSettings } from "@/modules/crm/server/billing";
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
  // Invoices and proformas print the invoice terms. Until staff save the draft's terms box, issuing uses the current
  // defaults, so the box shows those.
  const showTerms = d.status === "draft" && (d.kind === "invoice" || d.kind === "proforma");
  const terms = showTerms && !data.termsEdited ? (await getBillingSettings()).invoiceTerms : data.terms ?? [];
  const canBilling = can(admin.role, "billing");
  const t = computeTotals(data.lines, data.discount, data.tax);
  // Drafts are deleted from the editor below. Issued and cancelled ones only by the owner, to free space.
  const canDelete = d.status !== "draft" && can(admin.role, "system");
  const notes = (children ?? []).map((c) => `${DOC_KIND_LABEL[c.kind] ?? "Note"} ${c.number ?? "(draft)"}`);
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: `/admin/bookings/${d.booking.id}`, label: `Booking ${d.booking.reference}` }} title={`${label} ${d.number ?? ""}`.trim()}
        status={{ tone: statusTone(d.status), label: d.status === "issued" ? "Issued" : d.status === "draft" ? "Draft" : "Cancelled" }}
        badges={d.booking.is_test && <Badge tone="amber">Test</Badge>}
        subtitle={<>For {data.customer.company || data.customer.name}{parent ? <> · against <Link href={`/admin/invoices/${parent.id}`} className="text-brand-700">{parent.number}</Link></> : null}{d.issued_at ? ` · issued ${formatDateTime(d.issued_at)} by ${d.issued_by}` : ""}</>}
        actions={canDelete ? (
          <DeleteRecord noun={label.toLowerCase()} name={`${label} ${d.number ?? ""}`.trim()} action={deleteDocumentAction.bind(null, d.id)} doneHref={`/admin/bookings/${d.booking.id}`}
            impact={notes.length ? `${notes.join(", ")} against it ${notes.length === 1 ? "goes" : "go"} too.` : null}
            description="It leaves the booking, and its link stops working for the customer. Payments recorded against it stay on the booking. Download the PDF first if you need it for your GST records." />
        ) : undefined} />

      {d.status === "draft" ? (
        <DraftEditor id={d.id} bookingId={d.booking.id} kindLabel={label} canBilling={canBilling} showTerms={showTerms} canSaveTerms={can(admin.role, "system")}
          tax={{ registered: data.tax.registered, rate: data.tax.rate, intraState: data.tax.intraState }}
          initial={{
            docDate: d.doc_date, discount: Number(data.discount ?? 0), notes: (data.notes ?? []).join("\n"), terms: terms.join("\n"),
            lines: data.lines.map((l) => ({ label: l.label, detail: l.detail ?? "", qty: l.qty ?? null, rate: l.rate ?? null, amount: Number(l.amount) })),
          }} />
      ) : (
        <>
          <IssuedActions id={d.id} kind={d.kind} status={d.status} canBilling={canBilling} />
          <Panel title="What it says" description={d.status === "cancelled" ? `Cancelled: ${d.cancel_reason}` : "Locked. Corrections go through credit or debit notes."}>
            <ul className="divide-y divide-line text-sm">
              {data.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 py-2"><span className="min-w-0 [overflow-wrap:anywhere]">{l.label}{l.detail ? <span className="block text-xs text-muted">{l.detail}</span> : null}</span><span className="tabular-nums">{rupees(l.amount)}</span></li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              {t.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd>− {rupees(t.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">Before GST</dt><dd className="tabular-nums">{rupees(t.taxable)}</dd></div>
              {t.cgst > 0 && <div className="flex justify-between"><dt className="text-muted">CGST + SGST</dt><dd className="tabular-nums">{rupees(t.cgst + t.sgst)}</dd></div>}
              {t.igst > 0 && <div className="flex justify-between"><dt className="text-muted">IGST</dt><dd className="tabular-nums">{rupees(t.igst)}</dd></div>}
              <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupees(t.total)}</dd></div>
            </dl>
          </Panel>
        </>
      )}

      {(children ?? []).length > 0 && (
        <Panel title="Notes against this invoice">
          <ul className="divide-y divide-line text-sm">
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
