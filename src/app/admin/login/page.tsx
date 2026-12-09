import { AuthShell } from "@/components/admin/auth-shell";
import { LoginForm } from "@/components/admin/auth-forms";
import { Alert } from "@/components/ui/misc";
import { adminConfig } from "@/modules/auth/credentials";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const cfg = adminConfig();
  return (
    <AuthShell
      title="Sign in to the admin"
      subtitle="For the TTBooking.in owner and staff"
      footer="If you forget your password, ask the owner to reset it under Staff"
    >
      {!cfg.configured && (
        <Alert tone="warn" className="mb-4">Sign-in is not configured yet. Add {cfg.missing.join(" and ")} to <code>.env</code>, then restart.</Alert>
      )}
      <LoginForm initialError={error === "forbidden" ? "This account is not authorised." : undefined} />
    </AuthShell>
  );
}
