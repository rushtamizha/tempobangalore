import Link from "next/link";
import { Plus, UserCog } from "lucide-react";
import { ResourceRows, type ResourceRow } from "@/components/admin/resource-rows";
import { EmptyState, PageTitle, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { serviceClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { adminConfig } from "@/modules/auth/credentials";
import { requireAdmin } from "@/modules/auth/guard";
import { isRole, ROLE_HELP, ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata = { title: "Staff" };

/** Staff logins in the Bookings list style, with what each role can do underneath. */
export default async function StaffPage() {
  await requireAdmin("system");
  const { data } = await serviceClient().from("staff_users").select("id, full_name, email, phone, role, is_active, last_login_at").order("is_active", { ascending: false }).order("full_name");
  const staff = data ?? [];
  const owner = adminConfig().email;

  const rows: ResourceRow[] = staff.map((s) => {
    const role = isRole(s.role)
      ? <Badge key="role" tone={s.role === "owner" ? "brand" : s.role === "accounts" ? "amber" : "green"}>{ROLE_LABEL[s.role]}</Badge>
      : <span key="role">{s.role}</span>;
    const state = s.is_active ? <Badge key="state" tone="green">Active</Badge> : <Badge key="state" tone="slate">Switched off</Badge>;
    const seen = s.last_login_at ? formatDateTime(s.last_login_at) : "Not yet";
    return {
      id: s.id, href: `/admin/staff/${s.id}`, titleText: s.full_name, title: s.full_name, sub: s.email, phone: s.phone || undefined,
      cells: [role, state, <span key="seen" className="text-xs text-muted">{seen}</span>],
      details: [
        { label: "Email", value: s.email }, { label: "Mobile", value: s.phone }, { label: "Role", value: role },
        { label: "Status", value: state }, { label: "Last sign-in", value: seen },
      ],
    };
  });

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Staff"
        count={staff.length}
        description={`Who can sign in to this admin, and what each role can see.${owner ? ` The main owner login (${owner}) is set in the server settings.` : ""}`}
        actions={<Button asChild size="sm" className="h-10"><Link href="/admin/staff/new"><Plus aria-hidden /> Add staff</Link></Button>}
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <ResourceRows rows={rows} singular="Staff member" avatars
          headers={[{ label: "Name" }, { label: "Role" }, { label: "Status" }, { label: "Last sign-in" }]}
          empty={<EmptyState icon={UserCog} title="No staff logins yet" text="Add your sales and accounts team so each person signs in with their own email." />} />
      </div>
      <Panel title="What each role can do" description="Pick the role when you add someone. You can change it later.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(["owner", "accounts", "sales"] as const).map((r) => (
            <div key={r}>
              <p className="text-sm font-semibold text-ink">{ROLE_LABEL[r]}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{ROLE_HELP[r]}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
