import { PermitTable, type PermitRow } from "@/components/admin/permit-table";
import { PageTitle } from "@/components/admin/ui";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";

export const metadata = { title: "State permits" };

/** The permit charged for each state a trip can end in, for every vehicle, on one screen with one Save. */
export default async function PermitsPage() {
  await requireAdmin("pricing");
  const { data } = await serviceClient().from("permit_charges").select("id, state_name, amount, keywords, updated_at").is("model_id", null).order("state_name");
  const rows = ((data ?? []) as { id: string; state_name: string; amount: number; keywords: string[] | null; updated_at: string }[]);
  const initial: PermitRow[] = rows.map((r) => ({ id: r.id, state_name: r.state_name, amount: Number(r.amount), keywords: r.keywords ?? [] }));
  // Saved rows change after a save, which starts the list again from what is stored.
  const version = rows.map((r) => `${r.id}:${r.updated_at}`).join(",");

  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <PageTitle title="State permits" description="The permit for a vehicle to enter another state. When a trip ends in a state listed here, its permit is added to the fare." />
      <PermitTable key={version} initial={initial} />
    </div>
  );
}
