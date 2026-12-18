import Link from "next/link";
import { Plane, Plus } from "lucide-react";
import { AirportPriceTable, type AirportPriceRow } from "@/components/admin/airport-price-table";
import { EmptyState } from "@/components/admin/crm/list-bits";
import { SegmentedTabs } from "@/components/admin/list-ui";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";

export const metadata = { title: "Airport prices" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

/** Ranges to start from before any are saved: the owner's own example, up to 100 km and then up to 200 km. */
const FIRST_RANGES = [100, 200];

/**
 * Airport transfer prices by km range, one airport at a time: the km ranges once, then every vehicle's price for each,
 * in one table with one Save. Pickups and drops cost the same.
 */
export default async function AirportPricingPage({ searchParams }: { searchParams: Promise<{ airport?: string }> }) {
  await requireAdmin("pricing");
  const sp = await searchParams;
  const db = serviceClient();
  const { data: airports } = await db.from("airports").select("id, code, name, city, is_active").order("code");
  const list = ((airports ?? []) as any[]).filter((a) => a.is_active);
  const airport = list.find((a) => a.id === sp.airport) ?? list[0];

  const header = (
    <PageTitle title="Airport prices" description="Airport pickups and drops are priced by the road distance between the airport and the customer's place. Set the km ranges, then each vehicle's price for each range."
      actions={<>
        <Button asChild variant="outline" size="sm" className="h-10 bg-white"><Link href="/admin/airports">Airports</Link></Button>
        <Button asChild size="sm" className="h-10"><Link href="/admin/airports/new"><Plus aria-hidden /> Add airport</Link></Button>
      </>} />
  );
  if (!airport) {
    return (
      <div className="max-w-6xl">
        {header}
        <div className="rounded-2xl border border-line bg-white">
          <EmptyState icon={<Plane />} title="No airports yet" text="Add an airport first, then set every vehicle's prices for it here."
            action={<Button asChild size="sm" className="mt-4"><Link href="/admin/airports/new"><Plus aria-hidden /> Add airport</Link></Button>} />
        </div>
      </div>
    );
  }

  const [{ data: models }, { data: fares }, { data: rule }] = await Promise.all([
    db.from("vehicle_models").select("id, name, seats, availability, images:vehicle_images(url, sort_order)").order("sort_order"),
    db.from("airport_fares").select("id, model_id, direction, included_km, price, tax_percent").eq("airport_id", airport.id).eq("is_active", true),
    // GST for a first price: what the vehicles' outstation fares use.
    db.from("fare_rules").select("tax_percent").eq("is_active", true).limit(1).maybeSingle(),
  ]);
  const af = ((fares ?? []) as any[]).filter((r) => Number(r.included_km) > 0);
  const saved = [...new Set(af.map((r) => Number(r.included_km)))].sort((a, b) => a - b);
  const ranges = saved.length ? saved : FIRST_RANGES;
  // Pickups and drops are saved with the same price; the pickup row is read first.
  const priceOf = (modelId: string, km: number) => {
    const rows = af.filter((r) => r.model_id === modelId && Number(r.included_km) === km);
    const row = rows.find((r) => r.direction === "pickup") ?? rows[0];
    return row ? Number(row.price) : null;
  };
  const rows: AirportPriceRow[] = ((models ?? []) as any[]).map((m) => ({
    model_id: m.id, name: m.name, seats: m.seats, hidden: m.availability === "hidden",
    cover: [...(m.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0]?.url ?? null,
    prices: ranges.map((km) => priceOf(m.id, km)),
  }));
  const tax = af.length ? Number(af[0].tax_percent) : rule ? Number((rule as any).tax_percent) : 0;
  // Saved rows change after a save, which starts the table again from what is stored.
  const version = `${airport.id}:${af.map((r) => `${r.id}:${r.price}`).sort().join(",")}`;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      {header}
      {list.length > 1 && (
        <SegmentedTabs label="Airport" items={list.map((a) => ({ href: `/admin/airport-pricing?airport=${a.id}`, label: `${a.code} · ${a.city}`, active: a.id === airport.id }))} />
      )}
      <AirportPriceTable key={version} airportId={airport.id} airportLabel={`${airport.code} · ${airport.name}`} initial={{ ranges, rows, tax }} />
    </div>
  );
}
