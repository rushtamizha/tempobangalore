import { serviceClient } from "@/lib/supabase/admin";
import { ClicksView, DEFAULT_PERIOD, PERIODS, since, type Period, type Press } from "@/components/admin/clicks-view";
import { requireAdmin } from "@/modules/auth/guard";

export const metadata = { title: "Call & WhatsApp clicks" };

/**
 * Who pressed Call or WhatsApp on the website, where they came from, their town and the page they were on. Each
 * visitor counts once per button. Presses from search engines, link previews and staff signed in to the admin aren't
 * counted (src/app/api/track/contact/route.ts).
 */
export default async function ClicksPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireAdmin("crm");
  const sp = await searchParams;
  const period = (PERIODS.find((p) => p.key === sp.period)?.key ?? DEFAULT_PERIOD) as Period;
  const from = since(period);
  let q = serviceClient().from("contact_clicks")
    .select("id, kind, page, landing_page, source, campaign, city, region, country, device, created_at")
    .order("created_at", { ascending: false }).limit(5000);
  if (from) q = q.gte("created_at", from);
  const { data, error } = await q;
  const missingTable = Boolean(error && (error.code === "PGRST205" || error.code === "42P01" || /contact_clicks/.test(error.message)));
  if (error && !missingTable) console.error("contact clicks failed to load", error.message);
  return (
    <ClicksView rows={(data ?? []) as Press[]} period={period} state={missingTable ? "no-table" : error ? "error" : "ok"} />
  );
}
