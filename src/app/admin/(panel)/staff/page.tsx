import Link from "next/link";
import { Plus, UserCog } from "lucide-react";
import { PageTitle } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { adminConfig } from "@/modules/auth/credentials";
import { requireAdmin } from "@/modules/auth/guard";
import { isRole, ROLE_HELP, ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  await requireAdmin("system");
  const { data } = await serviceClient().from("staff_users").select("id, full_name, email, phone, role, is_active, last_login_at").order("is_active", { ascending: false }).order("full_name");
  const staff = data ?? [];
  const owner = adminConfig().email;

  return (
    <div>
      <PageTitle
        title="Staff"
        count={staff.length + 1}
        description="Who can sign in to this admin, and what each role can see."
        actions={<Button asChild size="sm" className="h-10 rounded-xl"><Link href="/admin/staff/new"><Plus aria-hidden /> Add staff</Link></Button>}
      />
      <div className="overflow-hidden rounded-2xl border border-line/80 bg-white">
        <ul className="divide-y divide-line/70">
          <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-white uppercase">{owner?.[0] ?? "O"}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-ink">Main owner login</p>
              <p className="truncate text-xs text-muted">{owner} · set in the server settings</p>
            </div>
            <Badge tone="brand">Owner</Badge>
          </li>
          {staff.map((s) => (
            <li key={s.id} className="relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-brand-50/40 sm:gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 uppercase">{s.full_name[0]}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/staff/${s.id}`} className="block truncate font-semibold text-ink after:absolute after:inset-0 hover:text-brand-700">{s.full_name}</Link>
                <p className="truncate text-xs text-muted">{s.email}{s.last_login_at ? ` · last sign-in ${formatDateTime(s.last_login_at)}` : " · hasn't signed in yet"}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                {isRole(s.role) && <Badge tone={s.role === "owner" ? "brand" : s.role === "accounts" ? "amber" : "green"}>{ROLE_LABEL[s.role]}</Badge>}
                {!s.is_active && <Badge tone="slate">Switched off</Badge>}
              </div>
            </li>
          ))}
          {!staff.length && (
            <li className="px-4 py-12 text-center">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface"><UserCog className="size-5 text-muted" aria-hidden /></span>
              <p className="font-semibold text-ink">No staff logins yet</p>
              <p className="mt-1 text-sm text-muted">Add your sales and accounts team so each person signs in with their own email.</p>
            </li>
          )}
        </ul>
      </div>
      <section className="mt-4 grid grid-cols-1 gap-3 sm:mt-6 md:grid-cols-3" aria-label="Roles">
        {(["owner", "accounts", "sales"] as const).map((r) => (
          <div key={r} className="rounded-2xl border border-line/80 bg-white p-4">
            <p className="text-sm font-semibold text-ink">{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{ROLE_HELP[r]}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
