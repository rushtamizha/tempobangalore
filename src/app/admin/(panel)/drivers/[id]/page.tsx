import { notFound } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { DriverForm, type DriverValue, type KnownVehicle } from "@/components/admin/crm/driver-form";
import { RecordHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { serviceClient } from "@/lib/supabase/admin";
import { deleteRecord } from "@/modules/admin/actions";
import { driverHasPayments, driverImpact, OWNER_ONLY } from "@/modules/admin/in-use";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { getSettings } from "@/modules/content/queries";
import { DELETE_TEXT, whatsappLink } from "@/modules/crm/shared";
import { pricesFromRows } from "@/modules/crm/vendor-fleet";

export const metadata = { title: "Driver" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/**
 * A driver: their details, then one card for each vehicle they usually drive with what they charge us for it, saved
 * together like a vendor. The list of drivers stays the shared list at /admin/drivers.
 */
export default async function DriverPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin("vendors");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const [{ data: driver }, { data: vehicles }, { data: models }, { data: vendors }, { data: drivers }, { data: rates }, settings] = await Promise.all([
    isNew ? Promise.resolve({ data: null as any }) : db.from("drivers").select("*").eq("id", id).maybeSingle(),
    // Every saved vehicle, so a typed number plate can be matched to one we already have.
    db.from("vehicles").select("id, registration_no, model_id, status, vendor_id, driver_id").order("registration_no"),
    db.from("vehicle_models").select("id, name, seats").order("sort_order"),
    db.from("vendors").select("id, name, is_active").order("name"),
    db.from("drivers").select("id, full_name"),
    isNew ? Promise.resolve({ data: [] as any[] }) : db.from("driver_rates").select("*").eq("driver_id", id).order("created_at"),
    getSettings(),
  ]);
  if (!isNew && !driver) notFound();

  const names = new Map((drivers ?? []).map((d: any) => [d.id as string, d.full_name as string]));
  const known: KnownVehicle[] = (vehicles ?? []).map((x: any) => ({
    id: x.id, registration_no: x.registration_no, model_id: x.model_id, status: x.status, vendor_id: x.vendor_id ?? null,
    driver_id: x.driver_id ?? null, driver_name: x.driver_id ? names.get(x.driver_id) ?? null : null,
  }));
  const s = (x: unknown) => (x == null ? "" : String(x));
  const initial: DriverValue = {
    full_name: s(driver?.full_name), phone: s(driver?.phone), license_no: s(driver?.license_no), vendor_id: s(driver?.vendor_id),
    is_active: driver ? Boolean(driver.is_active) : true, notes: s(driver?.notes),
    vehicles: isNew ? [] : known.filter((k) => k.driver_id === id).map((k) => ({
      key: k.id, id: k.id, model_id: k.model_id, registration_no: k.registration_no, status: k.status,
      ...pricesFromRows((rates ?? []).filter((r: any) => r.vehicle_id === k.id)),
    })),
  };

  const vendorName = driver?.vendor_id ? (vendors ?? []).find((x: any) => x.id === driver.vendor_id)?.name : null;
  const about = driver ? [vendorName ? `Drives for ${vendorName}` : "Our own driver", driver.phone].filter(Boolean).join(" · ") : "";
  const phone = s(driver?.phone).replace(/\s/g, "");
  // Payments to them go with them, so only the owner deletes a driver who has been paid.
  const [impact, ownerOnly] = driver ? await Promise.all([driverImpact(id), can(admin.role, "system") ? false : driverHasPayments(id)]) : [null, false];

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/drivers", label: "Drivers" }} title={isNew ? "New driver" : driver.full_name}
        status={driver ? { tone: driver.is_active ? "green" : "slate", label: driver.is_active ? "Active" : "Not active" } : undefined}
        subtitle={about || "Their details, the vehicles they drive and their prices, saved together."}
        actions={driver ? <>
          {phone && <Button asChild variant="outline" size="sm" className="h-10 bg-white max-sm:flex-1"><a href={`tel:${phone}`}><Phone aria-hidden /> Call</a></Button>}
          {phone && <Button asChild variant="success" size="sm" className="h-10 max-sm:flex-1"><a href={whatsappLink(phone, `Hi ${driver.full_name}, `)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp</a></Button>}
          <DeleteRecord noun="driver" name={driver.full_name} impact={impact} action={deleteRecord.bind(null, "drivers", id)} doneHref="/admin/drivers"
            blocked={ownerOnly ? `${OWNER_ONLY.driver} To stop offering this driver, switch off Active.` : null}
            description={DELETE_TEXT.driver} />
        </> : undefined} />
      <DriverForm key={driver?.updated_at ?? "new"} id={isNew ? null : id} initial={initial} models={models ?? []} vendors={vendors ?? []}
        known={known} canOwnVehicles={can(admin.role, "fleet")} packages={settings.booking.localPackages} />
    </div>
  );
}
