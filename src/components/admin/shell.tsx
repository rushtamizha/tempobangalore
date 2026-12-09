import { ConfirmProvider } from "./confirm";
import type { AdminIdentity } from "@/modules/auth/guard";
import { ROLE_LABEL } from "@/modules/auth/permissions";
import { adminNav } from "./nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AdminShell({ admin, children }: { admin: AdminIdentity; children: React.ReactNode }) {
  const nav = adminNav(admin.role);
  const user = { email: admin.email, name: admin.name, role: ROLE_LABEL[admin.role] };
  return (
    <div className="admin-ui flex min-h-dvh bg-[#f5f7fb]">
      <Sidebar nav={nav} user={user} />
      {/* overflow-x: clip (not hidden) keeps sticky bars working and trims full-width backdrops at the column edge. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <Topbar nav={nav} user={user} />
        <main className="mx-auto w-full max-w-[1400px] min-w-0 flex-1 p-3 sm:p-6 lg:p-8"><ConfirmProvider>{children}</ConfirmProvider></main>
      </div>
    </div>
  );
}
