import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeIndianRupee, CalendarCheck, CircleAlert, Clock, FileText, Inbox, MessageCircle, Phone, Wallet } from "lucide-react";
import { PropertyGrid, SummaryStrip } from "@/components/admin/crm/booking-overview";
import { CustomerForm } from "@/components/admin/crm/customer-form";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { routeOf, whenLabel } from "@/components/admin/crm/list-bits";
import { RecordProvider, RecordTabs, TabLink } from "@/components/admin/crm/record-tabs";
import { statusTone } from "@/components/admin/status-tone";
import { Panel, RecordHeader } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { serviceClient } from "@/lib/supabase/admin";
import { cn, formatDate } from "@/lib/utils";
import { customerImpact } from "@/modules/admin/in-use";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { TRIP_LABELS, type TripType } from "@/modules/bookings/schemas";
import { deleteCustomerAction } from "@/modules/crm/actions/customers";
import { onStatement, statementAmount } from "@/modules/crm/documents/model";
import { BOOKING_STATUS_LABEL, DELETE_TEXT, ENQUIRY_STATUS_LABEL, rupees, whatsappLink } from "@/modules/crm/shared";

export const metadata = { title: "Customer" };

const TABS = ["overview", "details"];
/** Bookings that count towards what the customer pays (requests, live trips and finished ones). */
const LIVE = new Set(["pending_confirmation", "confirmed", "assigned", "in_progress", "completed"]);
const OPEN_ENQUIRY = new Set(["new", "contacted", "quoted"]);
const num = (x: unknown) => Number(x ?? 0);
const none = (text: string) => <span className="text-muted">{text}</span>;

/* eslint-disable @typescript-eslint/no-explicit-any -- rows and journey JSON from Supabase */

/** One customer on one screen, laid out like a booking: who they are, their money, their trips and enquiries. */
export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const admin = await requireAdmin("crm");
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const [{ data: c }, { data: bookingRows }, { data: enquiryRows }] = await Promise.all([
    db.from("guest_leads").select("id, full_name, phone, email, company, gstin, state, billing_address, created_at, last_seen_at").eq("id", id).maybeSingle(),
    db.from("bookings").select("id, reference, status, quotation_id, start_at, trip_type, journey, is_test, cancellation_charge, model:vehicle_models(name)").eq("lead_id", id).order("start_at", { ascending: false }),
    db.from("enquiries").select("id, status, trip_type, journey, pickup_address, created_at").eq("lead_id", id).order("created_at", { ascending: false }),
  ]);
  if (!c) notFound();
  const bookings = (bookingRows ?? []) as any[];
  const enquiries = (enquiryRows ?? []) as any[];
  const { data: finRows } = bookings.length
    ? await db.from("booking_finance").select("booking_id, expected_total, received, refunded, balance_due").in("booking_id", bookings.map((b) => b.id))
    : { data: [] };
  const fin = new Map(((finRows ?? []) as any[]).map((f) => [f.booking_id as string, f]));

  const live = bookings.filter((b) => LIVE.has(b.status));
  const billed = live.reduce((s, b) => s + num(fin.get(b.id)?.expected_total), 0);
  const received = bookings.reduce((s, b) => s + num(fin.get(b.id)?.received) - num(fin.get(b.id)?.refunded), 0);
  const due = live.reduce((s, b) => s + Math.max(0, num(fin.get(b.id)?.balance_due)), 0);
  const now = Date.now();
  const next = live.filter((b) => b.status !== "completed" && new Date(b.start_at).getTime() >= now)
    .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())[0];
  const openEnquiries = enquiries.filter((e) => OPEN_ENQUIRY.has(e.status)).length;
  const tripOf = (r: any) => [TRIP_LABELS[r.trip_type as TripType], routeOf(r.journey) || r.pickup_address].filter(Boolean).join(" · ");
  // The statement PDF lists the same bookings: the ones that charge something or had money move on them.
  const hasStatement = bookings.some((b) => {
    const f = fin.get(b.id);
    return onStatement(statementAmount(b.status, num(f?.expected_total), num(b.cancellation_charge)), num(f?.received) + num(f?.refunded) > 0 ? 1 : 0);
  });
  // Only the owner deletes customers.
  const canDelete = can(admin.role, "system");
  const impact = canDelete ? await customerImpact(id) : null;

  const overview = (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4 sm:space-y-6">
        <Panel title="Bookings" description={bookings.length ? "Newest trip first." : undefined}>
          {bookings.length ? (
            <ul className="divide-y divide-line text-sm">
              {bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-56">
                    <Link href={`/admin/bookings/${b.id}`} className="font-mono font-semibold text-brand-700 hover:underline">{b.reference}</Link>
                    <p className="mt-0.5 truncate text-xs text-muted">{whenLabel(b.start_at)} · {tripOf(b)}{b.model?.name ? ` · ${b.model.name}` : ""}</p>
                  </div>
                  <Badge tone={statusTone(b.status)}>{b.status === "pending_confirmation" && !b.quotation_id ? "New" : BOOKING_STATUS_LABEL[b.status] ?? b.status}</Badge>
                  {b.is_test && <Badge tone="amber">Test</Badge>}
                  <span className="min-w-20 text-right font-medium tabular-nums">{fin.get(b.id) && num(fin.get(b.id).expected_total) > 0 ? rupees(fin.get(b.id).expected_total) : none("No price")}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No bookings yet.</p>}
        </Panel>
        <Panel title="Enquiries" description={enquiries.length ? "Newest first." : undefined}>
          {enquiries.length ? (
            <ul className="divide-y divide-line text-sm">
              {enquiries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-56">
                    <Link href={`/admin/enquiries/${e.id}`} className="font-medium text-brand-700 hover:underline">Enquiry of {formatDate(e.created_at)}</Link>
                    <p className="mt-0.5 truncate text-xs text-muted">{tripOf(e) || "Trip not given"}</p>
                  </div>
                  <Badge tone={statusTone(e.status)}>{ENQUIRY_STATUS_LABEL[e.status] ?? e.status}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No enquiries.</p>}
        </Panel>
      </div>
      <div className="min-w-0 space-y-4 sm:space-y-6">
        <Panel title="Contact and billing" action={<TabLink tab="details" className={buttonVariants({ variant: "outline", size: "sm" })}>Edit</TabLink>}>
          <PropertyGrid items={[
            { label: "Mobile", value: c.phone },
            { label: "Email", value: c.email || none("Not given"), wide: (c.email ?? "").length > 24 },
            { label: "Company", value: c.company || none("None") },
            { label: "GSTIN", value: c.gstin || none("None") },
            { label: "State", value: c.state || none("Not given") },
            { label: "Billing address", value: c.billing_address || none("Not given"), wide: true },
          ]} />
        </Panel>
      </div>
    </div>
  );

  return (
    <RecordProvider tabs={TABS} initialTab={tab}>
      <div className="max-w-6xl space-y-4 sm:space-y-5">
        <RecordHeader back={{ href: "/admin/customers", label: "Customers / Guest Leads" }} title={c.full_name}
          badges={bookings.length > 1 && <Badge tone="green">Repeat customer</Badge>}
          subtitle={<>{c.phone}{c.email ? ` · ${c.email}` : ""}{c.company ? ` · ${c.company}` : ""}<span className="hidden sm:inline"> · Customer since {formatDate(c.created_at)}</span></>}
          actions={<>
            <a href={`tel:${c.phone}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-10 bg-white max-sm:flex-1")}><Phone aria-hidden /> Call</a>
            <a href={whatsappLink(c.phone, `Hi ${c.full_name}, `)} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "success", size: "sm" }), "h-10 max-sm:flex-1")}><MessageCircle aria-hidden /> WhatsApp</a>
            {hasStatement && (
              <a href={`/api/admin/documents/statement/${c.id}`} target="_blank" rel="noopener" title="Every booking and payment in one PDF"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-10 bg-white max-sm:flex-1")}><FileText aria-hidden /> Statement</a>
            )}
            {canDelete && <DeleteRecord noun="customer" name={c.full_name} impact={impact} action={deleteCustomerAction.bind(null, id)} doneHref="/admin/customers"
              description={DELETE_TEXT.customer} />}
          </>} />

        <SummaryStrip items={[
          { icon: CalendarCheck, label: "Bookings", value: String(bookings.length), sub: next ? `Next trip ${formatDate(next.start_at)}` : bookings[0] ? `Last trip ${formatDate(bookings[0].start_at)}` : "None yet" },
          { icon: Inbox, label: "Enquiries", value: String(enquiries.length), sub: openEnquiries ? `${openEnquiries} open` : "None open" },
          { icon: Wallet, label: "Customer pays", value: rupees(billed), sub: live.length ? `Across ${live.length} booking${live.length > 1 ? "s" : ""}` : "No bookings yet" },
          { icon: BadgeIndianRupee, label: "Received", value: rupees(received), sub: "Less any refunds" },
          { icon: CircleAlert, label: "Balance due", value: rupees(due), sub: due > 0.5 ? "Still to collect" : "Nothing due", tone: due > 0.5 ? "warn" : "good" },
          { icon: Clock, label: "Last activity", value: formatDate(c.last_seen_at), sub: `Customer since ${formatDate(c.created_at)}` },
        ]} />

        <RecordTabs label="Customer sections" tabs={[
          { id: "overview", label: "Overview", count: bookings.length + enquiries.length || undefined, content: overview },
          { id: "details", label: "Details", content: (
            <div className="max-w-4xl">
              <CustomerForm id={c.id} phone={c.phone} initial={{
                fullName: c.full_name ?? "", email: c.email ?? "", company: c.company ?? "", gstin: c.gstin ?? "", state: c.state ?? "", billingAddress: c.billing_address ?? "",
              }} />
            </div>
          ) },
        ]} />
      </div>
    </RecordProvider>
  );
}
