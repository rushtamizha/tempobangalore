import { formatDate } from "@/lib/utils";
import { RecordHeader } from "@/components/admin/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationCustomerPicker, type FollowUpItem } from "@/components/admin/crm/quotation-customer-picker";
import { QuotationActions, QuotationForm, type QuotationValue } from "@/components/admin/crm/quotation-form";
import { Badge } from "@/components/ui/misc";
import { statusTone } from "@/components/admin/status-tone";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { getAirports, getSettings } from "@/modules/content/queries";
import { getBillingSettings } from "@/modules/crm/server/billing";
import { QUOTATION_STATUS_LABEL, SERVICE_LABEL, quotationNote, rupees, emptyTrip, todayIST, tripFormFrom, tripFromJourney, type ServiceType, emptyCustomer } from "@/modules/crm/shared";

export const metadata = { title: "Quotation" };

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default async function QuotationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enquiry?: string; manual?: string }> }) {
  const admin = await requireAdmin("crm");
  const { id } = await params;
  const { enquiry: enquiryId, manual } = await searchParams;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const [{ data: q }, { data: models }, airports, { booking: bookingSettings }, billing] = await Promise.all([
    // quotations.booking_id names the booking it sits on (bookings.quotation_id points back), hence the named link.
    isNew ? Promise.resolve({ data: null }) : db.from("quotations").select("*, booking:bookings!quotations_booking_id_fkey(id, reference, status)").eq("id", id).maybeSingle(),
    db.from("vehicle_models").select("id, name, seats").order("sort_order"),
    getAirports().catch(() => []),
    getSettings(),
    getBillingSettings(),
  ]);
  if (!isNew && !q) notFound();
  // Open enquiries for the "Who is this quotation for?" picker, due follow-ups first.
  const { data: open } = isNew
    ? await db.from("enquiries")
      .select("id, status, next_follow_up_at, created_at, service_type, trip_type, journey, is_test, lead:guest_leads(full_name, phone)")
      .in("status", ["new", "contacted", "quoted"]).order("next_follow_up_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(150)
    : { data: [] };
  const followUps: FollowUpItem[] = (open ?? []).map((e) => {
    const lead = e.lead as unknown as { full_name: string; phone: string } | null;
    const pickupAt = (e.journey as { pickupAt?: unknown } | null)?.pickupAt;
    return {
      id: e.id, name: lead?.full_name ?? "Customer", phone: lead?.phone ?? "", status: e.status,
      service: SERVICE_LABEL[(e.service_type ?? e.trip_type) as ServiceType] ?? "Trip",
      tripDate: typeof pickupAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(pickupAt) ? pickupAt.slice(0, 16) : null,
      followUpAt: e.next_follow_up_at, isTest: Boolean(e.is_test),
    };
  });
  let initial: QuotationValue;
  if (q) {
    const t = (q.trip ?? {}) as Record<string, unknown>;
    initial = {
      enquiryId: q.enquiry_id, isTest: q.is_test, serviceType: q.service_type, modelId: q.model_id, discount: Number(q.discount), validUntil: q.valid_until ?? todayIST(), notes: q.notes ?? "",
      // Its own terms, or for a quotation saved before it had any, the default terms it has been printing.
      terms: (Array.isArray(t.terms) ? t.terms.map(String) : billing.quotationTerms).join("\n"),
      customer: { ...emptyCustomer(), name: q.customer_name, phone: q.customer_phone ?? "", email: q.customer_email ?? "", company: String(t.company ?? ""), address: String(t.address ?? ""), gstin: String(t.gstin ?? "") },
      trip: tripFormFrom(t),
      lines: (q.lines as { label: string; detail?: string; qty?: number | null; rate?: number | null; amount: number }[]).map((l) => ({ label: l.label, detail: l.detail ?? "", qty: l.qty ?? null, rate: l.rate ?? null, amount: Number(l.amount) })),
    };
  } else {
    const { data: e } = enquiryId && /^[0-9a-f-]{36}$/i.test(enquiryId)
      ? await db.from("enquiries").select("*, lead:guest_leads(full_name, phone, email, company, billing_address, gstin, state, state_code)").eq("id", enquiryId).maybeSingle()
      : { data: null };
    const lead = (e?.lead ?? {}) as Record<string, string | null>;
    const service = ((e?.service_type ?? e?.trip_type) ?? "round_trip") as ServiceType;
    const model = (models ?? []).find((m) => m.id === e?.model_id);
    initial = {
      enquiryId: e?.id ?? null, isTest: e?.is_test ?? false, serviceType: service, modelId: e?.model_id ?? null, discount: 0,
      validUntil: addDays(todayIST(), billing.quoteValidDays), notes: quotationNote(service), terms: billing.quotationTerms.join("\n"),
      customer: { ...emptyCustomer(), name: lead.full_name ?? "", phone: lead.phone ?? "", email: lead.email ?? "", company: lead.company ?? "", address: lead.billing_address ?? "", gstin: lead.gstin ?? "", state: lead.state ?? "", stateCode: lead.state_code ?? "" },
      trip: e ? { ...tripFromJourney(e.journey, e.pickup_address), passengers: e.passenger_count ?? e.capacity ?? null, extra: (e.journey?.extra as Record<string, string>) ?? {} } : emptyTrip(),
      lines: [{ label: `${SERVICE_LABEL[service]}${model ? ` · ${model.name}` : ""}`, detail: "", qty: null, rate: null, amount: 0 }],
    };
  }
  const locked = q?.status === "accepted";
  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/quotations", label: "Quotations" }} title={q ? `Quotation ${q.number}` : "New quotation"}
        status={q ? { tone: statusTone(q.status, "quotation"), label: QUOTATION_STATUS_LABEL[q.status] } : undefined}
        badges={q?.is_test && <Badge tone="amber">Test</Badge>}
        subtitle={q ? <>{q.customer_name} · {rupees(q.total)}{q.valid_until ? ` · valid until ${formatDate(q.valid_until)}` : ""}{initial.enquiryId ? <> · <Link href={`/admin/enquiries/${initial.enquiryId}`} className="font-medium text-brand-700 hover:underline">From an enquiry</Link></> : null}</> : "Pick the customer, add the trip and the price, then send it."} />
      {isNew && <QuotationCustomerPicker items={followUps} selectedId={initial.enquiryId} manual={manual === "1"} />}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* A different customer means a fresh form, so the key changes with the chosen enquiry. */}
          <QuotationForm key={initial.enquiryId ?? (manual === "1" ? "manual" : "blank")} id={q?.id ?? null} initial={initial} locked={locked} models={models ?? []} airports={airports} packages={bookingSettings.localPackages}
            gst={{ registered: billing.gstRegistered, rate: billing.gstRegistered ? billing.gstRate : 0 }} canSaveTerms={can(admin.role, "system")} />
        </div>
        {q && <div className="min-w-0"><QuotationActions id={q.id} status={q.status} booking={q.booking ?? null} number={q.number} canDeleteAccepted={can(admin.role, "system")} /></div>}
      </div>
    </div>
  );
}
