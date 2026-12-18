import { MessageCircle, MousePointerClick, Phone } from "lucide-react";
import { whenLabel } from "@/components/admin/crm/list-bits";
import { SimpleTable } from "@/components/admin/crm/simple-table";
import { SegmentedTabs } from "@/components/admin/list-ui";
import { EmptyState, PageTitle, Panel } from "@/components/admin/ui";
import { Alert } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import { CONTACT_KIND_LABEL, type ContactKind } from "@/modules/analytics/contact-links";
import { DEVICE_LABEL, placeLabel, type Device } from "@/modules/analytics/sources";

export type Press = {
  id: string; kind: ContactKind; page: string; landing_page: string | null; source: string; campaign: string | null;
  city: string | null; region: string | null; country: string | null; device: Device; created_at: string;
};
type Tally = { label: string; call: number; whatsapp: number; total: number };

export const PERIODS = [
  { key: "today", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "all", label: "All time" },
] as const;
export type Period = (typeof PERIODS)[number]["key"];
export const DEFAULT_PERIOD: Period = "30";

/** Start of the period, in India time for Today. Null for all time. */
export function since(period: Period): string | null {
  if (period === "all") return null;
  if (period === "today") return `${new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+05:30`;
  return new Date(Date.now() - Number(period) * 86_400_000).toISOString();
}

const pageLabel = (path: string) => (path === "/" ? "Home page" : path);

function tally(rows: Press[], keyOf: (r: Press) => string | null): Tally[] {
  const m = new Map<string, Tally>();
  for (const r of rows) {
    const label = keyOf(r) ?? "Not known";
    const t = m.get(label) ?? { label, call: 0, whatsapp: 0, total: 0 };
    t[r.kind] += 1;
    t.total += 1;
    m.set(label, t);
  }
  return [...m.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

/** A ranked list with a thin bar per row: the biggest is the full width. */
function Ranked({ rows, limit = 8 }: { rows: Tally[]; limit?: number }) {
  const max = rows[0]?.total ?? 1;
  const more = rows.length - limit;
  return (
    <>
      <ol className="space-y-3">
        {rows.slice(0, limit).map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink" title={r.label}>{r.label}</span>
              <span className="shrink-0 text-xs text-muted tabular-nums">
                <span className="font-semibold text-ink">{r.total}</span>
                {r.call > 0 && r.whatsapp > 0 && <> · {r.call} Call, {r.whatsapp} WhatsApp</>}
                {r.call > 0 && !r.whatsapp && <> · Call</>}
                {r.whatsapp > 0 && !r.call && <> · WhatsApp</>}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden>
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(4, (r.total / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {more > 0 && <p className="mt-3 text-xs text-muted">And {more} more.</p>}
    </>
  );
}

function Stat({ label, value, sub, icon: Icon }: { label: string; value: number; sub: string; icon: typeof Phone }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-xs font-medium text-muted"><Icon className="size-4" aria-hidden /> {label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </div>
  );
}

/** Call & WhatsApp clicks: the counts, where people came from, their town, the page and the latest presses. */
export function ClicksView({ rows, period, state }: { rows: Press[]; period: Period; state: "ok" | "no-table" | "error" }) {
  const missingTable = state === "no-table";
  const error = state === "error";
  const calls = rows.filter((r) => r.kind === "call").length;
  const chats = rows.length - calls;
  const periodLabel = PERIODS.find((p) => p.key === period)!.label.toLowerCase();
  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Call & WhatsApp clicks"
        count={rows.length}
        description="People who pressed Call or WhatsApp on the website, where they came from and the page they were on. Each person counts once for each button, however many times they press it."
      />
      <SegmentedTabs label="Period" items={PERIODS.map((p) => ({
        href: p.key === DEFAULT_PERIOD ? "/admin/clicks" : `/admin/clicks?period=${p.key}`, label: p.label, active: p.key === period,
      }))} />

      {missingTable ? (
        <Alert tone="warn">Counting Call and WhatsApp presses needs one update to the database first. Until then the website counts nothing.</Alert>
      ) : error ? (
        <Alert tone="error">The clicks couldn&apos;t load. Refresh the page to try again.</Alert>
      ) : !rows.length ? (
        <Panel bodyClassName="p-0">
          <EmptyState icon={MousePointerClick} title={period === "all" ? "No presses yet" : `No presses ${period === "today" ? "today" : `in the ${periodLabel}`}`}
            text="When a visitor presses Call or WhatsApp on the website, it shows up here with where they came from." />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Stat icon={Phone} label="Call presses" value={calls} sub={`People who pressed Call, ${periodLabel}`} />
            <Stat icon={MessageCircle} label="WhatsApp presses" value={chats} sub={`People who pressed WhatsApp, ${periodLabel}`} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <Panel title="Where they came from" description="The website, app or ad that brought them. Direct means they typed the address or opened a saved link.">
              <Ranked rows={tally(rows, (r) => (r.campaign ? `${r.source} · ${r.campaign}` : r.source))} />
            </Panel>
            <Panel title="Town" description="Worked out from the internet connection, so it can be a nearby city.">
              <Ranked rows={tally(rows, (r) => placeLabel(r))} />
            </Panel>
            <Panel title="Page they pressed it on">
              <Ranked rows={tally(rows, (r) => pageLabel(r.page))} />
            </Panel>
            <Panel title="Phone or computer">
              <Ranked rows={tally(rows, (r) => DEVICE_LABEL[r.device] ?? r.device)} />
            </Panel>
          </div>
          <Panel title="Latest presses" description={rows.length > 50 ? "The 50 most recent." : undefined} bodyClassName="p-0">
            <SimpleTable
              rows={rows.slice(0, 50)}
              rowKey={(r) => r.id}
              empty="No presses yet."
              columns={[
                { label: "When", primary: true, render: (r) => <span className="whitespace-nowrap" title={formatDateTime(r.created_at)}>{whenLabel(r.created_at)}</span> },
                { label: "Button", render: (r) => CONTACT_KIND_LABEL[r.kind] },
                { label: "Came from", render: (r) => (r.campaign ? `${r.source} · ${r.campaign}` : r.source) },
                { label: "Town", render: (r) => placeLabel(r) ?? <span className="text-muted">Not known</span> },
                { label: "Device", render: (r) => DEVICE_LABEL[r.device] ?? r.device },
                { label: "Page", render: (r) => <span className="inline-block max-w-52 truncate align-bottom" title={r.page}>{pageLabel(r.page)}</span> },
              ]}
            />
          </Panel>
        </>
      )}
    </div>
  );
}
