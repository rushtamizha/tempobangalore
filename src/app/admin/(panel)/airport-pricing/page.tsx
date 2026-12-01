import Link from "next/link";
import { Plane, Plus } from "lucide-react";
import { AirportPriceTable, type AirportPriceRow } from "@/components/admin/airport-price-table";
import { EmptyState } from "@/components/admin/crm/list-bits";
import { SegmentedTabs } from "@/components/admin/list-ui";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { todayIST } from "@/modules/crm/shared";

export const metadata = { title: "Airport pricing" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const n = (x: unknown) => (x == null ? null : Number(x));
const opt = (x: unknown) => (x == null || Number(x) === 0 ? null : Number(x));

/** The row the website uses today: the latest one already in effect, or else the next one to start. */
function current<T extends { effective_from: string }>(rows: T[], today: string): T | undefined {
  const started = rows.filter((r) => r.effective_from <= today).sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  return started[0] ?? [...rows].sort((a, b) => a.effective_from.localeCompare(b.effective_from))[0];
}

/** Airport transfer prices, one airport at a time: every vehicle's pickup and drop price in one table with one Save. */
export default async function AirportPricingPage({ searchParams }: { searchParams: Promise<{ airport?: string }> }) {
  await requireAdmin("pricing");
  const sp = await searchParams;
  const db = serviceClient();
  const { data: airports } = await db.from("airports").select("id, code, name, city, is_active").order("code");
  const list = ((airports ?? []) as any[]).filter((a) => a.is_active);
  const airport = list.find((a) => a.id === sp.airport) ?? list[0];

  const header = (
    <PageTitle title="Airport pricing" description="One airport at a time: the transfer price for every vehicle, to and from the airport."
      actions={<>
        <Button asChild variant="outline" size="sm" className="h-10 rounded-xl bg-white"><Link href="/admin/airports">Airports</Link></Button>
        <Button asChild size="sm" className="h-10 rounded-xl"><Link href="/admin/airports/new"><Plus aria-hidden /> Add airport</Link></Button>
      </>} />
  );
  if (!airport) {
    return (
      <div className="max-w-6xl">
        {header}
        <div className="rounded-2xl border border-line/80 bg-white">
          <EmptyState icon={<Plane />} title="No airports yet" text="Add an airport first, then set every vehicle's price for it here."
            action={<Button asChild size="sm" className="mt-4"><Link href="/admin/airports/new"><Plus aria-hidden /> Add airport</Link></Button>} />
        </div>
      </div>
    );
  }

  const [{ data: models }, { data: fares }] = await Promise.all([
    db.from("vehicle_models").select("id, name, seats, availability, images:vehicle_images(url, sort_order)").order("sort_order"),
    db.from("airport_fares").select("*").eq("airport_id", airport.id).eq("is_active", true),
  ]);
  const today = todayIST();
  const af = (fares ?? []) as any[];
  const rows: AirportPriceRow[] = ((models ?? []) as any[]).map((m) => {
    const pickup = current(af.filter((r) => r.model_id === m.id && r.direction === "pickup"), today);
    const drop = current(af.filter((r) => r.model_id === m.id && r.direction === "drop"), today);
    const any = pickup ?? drop;
    return {
      model_id: m.id, name: m.name, seats: m.seats, hidden: m.availability === "hidden",
      cover: [...(m.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0]?.url ?? null,
      pickup_id: pickup?.id ?? null, pickup: n(pickup?.price), drop_id: drop?.id ?? null, drop: n(drop?.price),
      included_km: opt(any?.included_km), extra_km_rate: n(any?.extra_km_rate),
    };
  });
  const tax = af.length ? Number(af[0].tax_percent) : 0;
  // A new set of saved rows (prices added or cleared) starts the table again from what is stored.
  const version = `${airport.id}:${rows.map((r) => `${r.pickup_id ?? ""}.${r.drop_id ?? ""}`).join(",")}`;

  return (
    <div className="max-w-6xl space-y-4 sm:space-y-6">
      {header}
      {list.length > 1 && (
        <SegmentedTabs label="Airport" items={list.map((a) => ({ href: `/admin/airport-pricing?airport=${a.id}`, label: `${a.code} · ${a.city}`, active: a.id === airport.id }))} />
      )}
      <AirportPriceTable key={version} airportId={airport.id} airportLabel={`${airport.code} · ${airport.name}`} initial={rows} tax={tax} />
    </div>
  );
}
