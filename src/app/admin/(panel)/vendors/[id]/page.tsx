import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { StatStrip } from "@/components/admin/crm/money-bits";
import { VendorForm, type VendorValue } from "@/components/admin/crm/vendor-form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { getSettings } from "@/modules/content/queries";
import { vendorAccount } from "@/modules/crm/server/lists";
import { rupees, whatsappLink } from "@/modules/crm/shared";
import { fleetFromRows } from "@/modules/crm/vendor-fleet";

export const metadata = { title: "Vendor" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/**
 * A vendor: details, then one card per vehicle type with its number plates, photos and the price of every kind of trip,
 * and payment details at the side. Existing vendors also get a strip with their vehicles, trips and balance.
 */
export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("vendors");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const none = Promise.resolve({ data: [] as any[] });
  const [{ data: vendor }, { data: vehicles }, { data: rates }, { data: photos }, { data: models }, settings, account] = await Promise.all([
    isNew ? Promise.resolve({ data: null as any }) : db.from("vendors").select("*").eq("id", id).maybeSingle(),
    isNew ? none : db.from("vehicles").select("id, registration_no, model_id, status").eq("vendor_id", id).order("registration_no"),
    isNew ? none : db.from("vendor_rates").select("*").eq("vendor_id", id).order("created_at"),
    isNew ? none : db.from("vendor_models").select("model_id, cover_url, photos").eq("vendor_id", id),
    db.from("vehicle_models").select("id, name, seats").order("sort_order"),
    getSettings(),
    isNew ? Promise.resolve(null) : vendorAccount(id),
  ]);
  if (!isNew && !vendor) notFound();
  const vehicleIds = (vehicles ?? []).map((x: any) => x.id as string);
  const { data: used } = vehicleIds.length ? await db.from("bookings").select("vehicle_id").in("vehicle_id", vehicleIds) : { data: [] };
  const usedIds = new Set((used ?? []).map((u: any) => u.vehicle_id as string));
  const fleet = fleetFromRows({
    modelOrder: (models ?? []).map((m) => m.id),
    vehicles: (vehicles ?? []).map((x: any) => ({ id: x.id, registration_no: x.registration_no, model_id: x.model_id, status: x.status, usedOnTrips: usedIds.has(x.id) })),
    rates: rates ?? [],
    photos: photos ?? [],
  });
  const s = (x: unknown) => (x == null ? "" : String(x));
  const initial: VendorValue = {
    name: s(vendor?.name), contact_person: s(vendor?.contact_person), phone: s(vendor?.phone), whatsapp: s(vendor?.whatsapp), email: s(vendor?.email),
    city: s(vendor?.city), address: s(vendor?.address), gstin: s(vendor?.gstin), pan: s(vendor?.pan), bank_details: s(vendor?.bank_details),
    upi_id: s(vendor?.upi_id), is_active: vendor ? Boolean(vendor.is_active) : true, notes: s(vendor?.notes), fleet,
  };
  const canUpload = Boolean(env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET && env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME);

  // Key numbers for an existing vendor.
  const plates = fleet.flatMap((x) => x.vehicles);
  const inRepair = plates.filter((p) => p.status === "maintenance").length;
  const retired = plates.filter((p) => p.status === "retired").length;
  const names = fleet.map((x) => (models ?? []).find((m) => m.id === x.model_id)?.name).filter((n): n is string => Boolean(n));
  const stats = account ? [
    { label: "Vehicle types", value: String(fleet.length), sub: names.length ? `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""}` : "None added yet" },
    { label: "Vehicles", value: String(plates.length), sub: !plates.length ? "No number plates yet" : inRepair ? `${inRepair} in repair` : retired ? `${retired} not used any more` : "All active" },
    { label: "Trips", value: String(account.trips), sub: account.trips ? `${account.completed} completed` : "None yet" },
    { label: "Balance due", value: rupees(Math.max(0, account.balance)), warn: account.balance > 0.5, href: `/admin/vendor-payments?vendor=${id}`,
      sub: account.balance < -0.5 ? `${rupees(-account.balance)} paid ahead` : `Paid ${rupees(account.paid)} so far` },
  ] : [];
  const about = vendor ? [vendor.contact_person, vendor.city, vendor.phone].filter(Boolean).join(" · ") : "";
  const wa = vendor?.whatsapp || vendor?.phone;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <Link href="/admin/vendors" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Vendors</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{isNew ? "New vendor" : vendor.name}</h1>
            {vendor && <Badge tone={vendor.is_active ? "green" : "slate"}>{vendor.is_active ? "Active" : "Not active"}</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted">{about || "Their details, vehicles, photos and prices, saved together."}</p>
        </div>
        {(vendor?.phone || wa) && (
          <div className="flex flex-wrap gap-2">
            {vendor?.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${String(vendor.phone).replace(/\s/g, "")}`}><Phone aria-hidden /> Call</a></Button>}
            {wa && <Button asChild variant="success" size="sm"><a href={whatsappLink(wa, `Hi ${vendor.contact_person || vendor.name}, `)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>}
          </div>
        )}
      </div>
      {stats.length > 0 && <StatStrip label="Vendor summary" stats={stats} />}
      <VendorForm key={vendor?.updated_at ?? "new"} id={isNew ? null : id} initial={initial} models={models ?? []}
        packages={settings.booking.localPackages} canUpload={canUpload} />
    </div>
  );
}
