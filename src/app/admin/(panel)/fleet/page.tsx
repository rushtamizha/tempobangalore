/* eslint-disable @next/next/no-img-element -- small cover thumbnails */
import Link from "next/link";
import { Bus, Plus } from "lucide-react";
import { EmptyState } from "@/components/admin/crm/list-bits";
import { ListHead } from "@/components/admin/list-ui";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/misc";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { rupees } from "@/modules/crm/shared";

export const metadata = { title: "Our vehicles" };

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows */

const AVAILABILITY: Record<string, { label: string; tone: "green" | "amber" | "slate" }> = {
  available: { label: "Available", tone: "green" }, enquiry_only: { label: "Enquiry only", tone: "amber" }, hidden: { label: "Hidden", tone: "slate" },
};
const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.7fr)_minmax(0,0.6fr)_minmax(0,2fr)]";
const thumb = (url: string) => url.replace("/upload/f_auto,q_auto/", "/upload/f_auto,q_auto,c_fill,w_160,h_120/");

/** Every vehicle type on the website, with its cover photo, number plates and a summary of its prices. */
export default async function FleetPage() {
  await requireAdmin("fleet");
  const db = serviceClient();
  const [{ data: models }, { data: plates }, { data: fares }, { data: locals }, { data: airports }, { data: categories }] = await Promise.all([
    db.from("vehicle_models").select("id, name, seats, availability, category_id, category:vehicle_categories(name), images:vehicle_images(url, sort_order)").order("sort_order"),
    db.from("vehicles").select("model_id, status").is("vendor_id", null),
    db.from("fare_rules").select("model_id, trip_type, per_km").eq("is_active", true),
    db.from("local_packages").select("model_id, price").eq("is_active", true),
    db.from("airport_fares").select("model_id, price").eq("is_active", true),
    db.from("vehicle_categories").select("id, name").eq("is_published", true).order("sort_order"),
  ]);
  const of = <T extends { model_id: string }>(rows: T[] | null, id: string) => ((rows ?? []) as T[]).filter((r) => r.model_id === id);
  const low = (xs: number[]) => (xs.length ? Math.min(...xs) : null);

  const rows = ((models ?? []) as any[]).map((m) => {
    const cover = [...(m.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0]?.url as string | undefined;
    const own = of(plates as any[], m.id).filter((p) => p.status !== "retired");
    const rt = low(of(fares as any[], m.id).filter((f) => f.trip_type === "round_trip").map((f) => Number(f.per_km)));
    const ow = low(of(fares as any[], m.id).filter((f) => f.trip_type === "one_way").map((f) => Number(f.per_km)));
    const lp = of(locals as any[], m.id).map((l) => Number(l.price));
    const ap = low(of(airports as any[], m.id).map((a) => Number(a.price)));
    const prices = [
      rt != null && `Round trip ${rupees(rt)}/km`, ow != null && `One way ${rupees(ow)}/km`,
      lp.length > 0 && `${lp.length} hour ${lp.length === 1 ? "package" : "packages"} from ${rupees(low(lp))}`, ap != null && `Airport from ${rupees(ap)}`,
    ].filter(Boolean) as string[];
    return { id: m.id as string, name: m.name as string, seats: m.seats as number, category: m.category?.name as string | undefined, availability: m.availability as string, cover, plates: own.length, prices };
  });

  // Published categories with no vehicle on the website: the site lists them with fares on request (src/modules/content/fleet.ts).
  const waiting = ((categories ?? []) as { id: string; name: string }[])
    .filter((c) => !((models ?? []) as any[]).some((m) => m.category_id === c.id && m.availability !== "hidden"))
    .map((c) => c.name);
  const names = waiting.length > 1 ? `${waiting.slice(0, -1).join(", ")} and ${waiting.at(-1)}` : waiting[0];

  return (
    <div>
      <PageTitle title="Our vehicles" count={rows.length} description="Each vehicle type on the website: details, photos, your number plates and the prices for every kind of trip."
        actions={<Button asChild size="sm" className="h-10"><Link href="/admin/fleet/new"><Plus aria-hidden /> Add vehicle</Link></Button>} />
      {names && (
        <Alert tone="info" className="mb-4">
          {names} {waiting.length > 1 ? "have" : "has"} no vehicles yet. The website shows {waiting.length > 1 ? "them" : "it"} with fares on request and takes trip enquiries for {waiting.length > 1 ? "them" : "it"}. To show seats and fares there, use Add vehicle and choose the category.
        </Alert>
      )}
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {rows.length ? (
          <div className="md:px-3 md:pt-3 md:pb-2">
            <div className="hidden md:block"><ListHead cols={COLS}><span>Vehicle</span><span>On the website</span><span className="text-right">Our plates</span><span>Prices</span></ListHead></div>
            <ul className="divide-y divide-line md:divide-y-0">
              {rows.map((r) => {
                const a = AVAILABILITY[r.availability] ?? { label: r.availability, tone: "slate" as const };
                return (
                  <li key={r.id} className={`relative grid grid-cols-1 gap-2 px-4 py-3.5 text-sm transition-colors hover:bg-surface md:grid ${COLS} md:items-center md:gap-x-4 md:border-b md:border-line md:px-3 md:py-3 md:last:border-0`}>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted ring-1 ring-line">
                        {r.cover ? <img src={thumb(r.cover)} alt="" className="size-full object-cover" /> : <Bus className="size-5" aria-hidden />}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/admin/fleet/${r.id}`} className="block truncate font-medium text-ink after:absolute after:inset-0">{r.name}</Link>
                        <span className="block truncate text-xs text-muted">{[r.category, `${r.seats} seats`].filter(Boolean).join(" · ")}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 md:block"><Badge tone={a.tone}>{a.label}</Badge><span className="text-xs text-muted md:hidden">· {r.plates} of our plates</span></div>
                    <div className="hidden text-right text-ink/85 tabular-nums md:block">{r.plates}</div>
                    <div className="flex min-w-0 flex-wrap gap-1.5">
                      {r.prices.length
                        ? r.prices.map((p) => <span key={p} className="rounded-md bg-surface px-2 py-0.5 text-xs text-ink/80 tabular-nums">{p}</span>)
                        : <span className="text-xs font-medium text-amber-700">No prices yet</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <EmptyState icon={<Bus />} title="No vehicles yet" text="Add each vehicle type you rent out, with its photos and prices."
            action={<Button asChild size="sm" className="mt-4"><Link href="/admin/fleet/new"><Plus aria-hidden /> Add vehicle</Link></Button>} />
        )}
      </div>
    </div>
  );
}
