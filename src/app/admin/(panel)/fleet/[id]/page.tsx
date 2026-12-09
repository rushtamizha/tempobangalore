import { RecordHeader } from "@/components/admin/ui";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { FleetForm, type FleetAirport, type FleetValue } from "@/components/admin/fleet-form";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { deleteFleetVehicleAction } from "@/modules/admin/fleet-actions";
import { vehicleTypeImpact } from "@/modules/admin/in-use";
import { requireAdmin } from "@/modules/auth/guard";
import { getSettings } from "@/modules/content/queries";
import { todayIST } from "@/modules/crm/shared";

export const metadata = { title: "Vehicle" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const n = (x: unknown) => (x == null ? null : Number(x));
/** Zero defaults read back as blank, so an unused field looks unused. */
const opt = (x: unknown) => (x == null || Number(x) === 0 ? null : Number(x));
const AVAILABILITY_LABEL: Record<string, string> = { available: "Available", enquiry_only: "Enquiry only", hidden: "Hidden" };

/** The row the website uses today: the latest one already in effect, or else the next one to start. */
function current<T extends { effective_from: string }>(rows: T[], today: string): T | undefined {
  const started = rows.filter((r) => r.effective_from <= today).sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  return started[0] ?? [...rows].sort((a, b) => a.effective_from.localeCompare(b.effective_from))[0];
}

/** One vehicle type on the website: details, photos, our own number plates and the prices for every kind of trip. */
export default async function FleetVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("fleet");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const none = Promise.resolve({ data: [] as any[] });
  const [{ data: model }, { data: categories }, { data: images }, { data: plates }, { data: fares }, { data: locals }, { data: airportFares }, { data: airports }, settings] = await Promise.all([
    isNew ? Promise.resolve({ data: null as any }) : db.from("vehicle_models").select("*").eq("id", id).maybeSingle(),
    db.from("vehicle_categories").select("id, name").order("sort_order"),
    isNew ? none : db.from("vehicle_images").select("id, url, width, height, view, alt").eq("model_id", id).order("sort_order"),
    isNew ? none : db.from("vehicles").select("id, registration_no, status").eq("model_id", id).is("vendor_id", null).order("registration_no"),
    isNew ? none : db.from("fare_rules").select("*").eq("model_id", id).eq("is_active", true),
    isNew ? none : db.from("local_packages").select("*").eq("model_id", id).eq("is_active", true).order("hours"),
    isNew ? none : db.from("airport_fares").select("*").eq("model_id", id).eq("is_active", true),
    db.from("airports").select("id, code, name").eq("is_active", true).order("code"),
    getSettings(),
  ]);
  if (!isNew && !model) notFound();
  const plateIds = ((plates ?? []) as any[]).map((p) => p.id as string);
  const { data: used } = plateIds.length ? await db.from("bookings").select("vehicle_id").in("vehicle_id", plateIds) : { data: [] };
  const usedIds = new Set(((used ?? []) as any[]).map((u) => u.vehicle_id as string));

  const today = todayIST();
  const rt = current(((fares ?? []) as any[]).filter((r) => r.trip_type === "round_trip"), today);
  const ow = current(((fares ?? []) as any[]).filter((r) => r.trip_type === "one_way"), today);
  const af = (airportFares ?? []) as any[];
  const anyRow = rt ?? ow ?? (locals ?? [])[0] ?? af[0];
  const airportRows: FleetAirport[] = ((airports ?? []) as any[]).map((a) => {
    const pickup = current(af.filter((r) => r.airport_id === a.id && r.direction === "pickup"), today);
    const drop = current(af.filter((r) => r.airport_id === a.id && r.direction === "drop"), today);
    const any = pickup ?? drop;
    return {
      airport_id: a.id, pickup_id: pickup?.id ?? null, pickup: n(pickup?.price), drop_id: drop?.id ?? null, drop: n(drop?.price),
      included_km: opt(any?.included_km), extra_km_rate: n(any?.extra_km_rate),
    };
  });

  const initial: FleetValue = {
    name: model?.name ?? "", category_id: model?.category_id ?? "", seats: n(model?.seats), availability: model?.availability ?? "available",
    is_ac: Boolean(model?.is_ac), is_luxury: Boolean(model?.is_luxury), seating_layout: model?.seating_layout ?? "", description: model?.description ?? "",
    amenities: model?.amenities ?? [], inclusions: model?.inclusions ?? [], exclusions: model?.exclusions ?? [],
    photos: ((images ?? []) as any[]).map((i) => ({ id: i.id, url: i.url, width: i.width, height: i.height, view: i.view, alt: i.alt })),
    plates: ((plates ?? []) as any[]).map((p) => ({ id: p.id, registration_no: p.registration_no, status: p.status, usedOnTrips: usedIds.has(p.id) })),
    tax_percent: anyRow ? Number(anyRow.tax_percent) : 0,
    round_trip: { id: rt?.id ?? null, per_km: n(rt?.per_km), min_km_per_day: opt(rt?.min_km_per_day), driver_allowance_per_day: opt(rt?.driver_allowance_per_day), night_allowance: opt(rt?.night_allowance) },
    one_way: { id: ow?.id ?? null, per_km: n(ow?.per_km), min_km_one_way: opt(ow?.min_km_one_way), driver_allowance_per_day: opt(ow?.driver_allowance_per_day), extra_km_rate: n(ow?.extra_km_rate) },
    local: ((locals ?? []) as any[]).map((l) => ({ id: l.id, hours: n(l.hours), km: n(l.km), price: n(l.price), extra_km_rate: n(l.extra_km_rate), extra_hour_rate: n(l.extra_hour_rate) })),
    airports: airportRows,
  };
  const canUpload = Boolean(env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET && env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME);
  const category = ((categories ?? []) as any[]).find((c) => c.id === model?.category_id)?.name;
  const impact = model ? await vehicleTypeImpact(id) : null;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/fleet", label: "Our vehicles" }} title={isNew ? "New vehicle" : model.name}
        status={model ? { tone: model.availability === "available" ? "green" : model.availability === "hidden" ? "slate" : "amber", label: AVAILABILITY_LABEL[model.availability] ?? model.availability } : undefined}
        subtitle={model ? [category, `${model.seats} seats`].filter(Boolean).join(" · ") : "Details, photos, number plates and prices, saved together."}
        actions={model ? <>
          {model.availability !== "hidden" && <Button asChild variant="outline" size="sm" className="h-10 bg-white max-sm:flex-1"><a href={`/vehicles/${model.slug}`} target="_blank" rel="noopener"><ExternalLink aria-hidden /> View on website</a></Button>}
          <DeleteRecord noun="vehicle" name={model.name} impact={impact} action={deleteFleetVehicleAction.bind(null, id)} doneHref="/admin/fleet"
            description="This removes the vehicle from the website with its photos, prices and number plates. Vendors' plates and rates for it go too, and the photos are deleted from storage." />
        </> : undefined} />
      <FleetForm key={model?.updated_at ?? "new"} id={isNew ? null : id} slug={model?.slug ?? null} initial={initial}
        categories={(categories ?? []) as any[]} airports={(airports ?? []) as any[]} packages={settings.booking.localPackages} canUpload={canUpload} />
    </div>
  );
}
