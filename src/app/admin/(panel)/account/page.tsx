import { AccountForm } from "@/components/admin/crm/account-form";
import { PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/auth/guard";
import { ROLE_HELP, ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const admin = await requireAdmin();
  return (
    <div className="max-w-3xl">
      <PageTitle title="My account" description={`${admin.name} · ${admin.email} · ${ROLE_LABEL[admin.role]}`} />
      <p className="mb-4 rounded-2xl border border-line/80 bg-white p-4 text-sm text-muted sm:mb-6">{ROLE_HELP[admin.role]}</p>
      {admin.id ? (
        <AccountForm />
      ) : (
        <p className="rounded-2xl border border-line/80 bg-white p-4 text-sm text-muted">
          This is the main owner login. Its email and password are set in the server settings (ADMIN_EMAIL and ADMIN_PASSWORD_HASH).
        </p>
      )}
    </div>
  );
}
