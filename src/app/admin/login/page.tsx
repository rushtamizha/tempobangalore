import { AuthShell } from "@/components/admin/auth-shell";
import { LoginForm } from "@/components/admin/auth-forms";
import { Alert } from "@/components/ui/misc";
import { adminConfig } from "@/modules/auth/credentials";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const cfg = adminConfig();
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Please enter your details to sign in"
      footer="Access is restricted to authorised administrators."
    >
      {!cfg.configured && (
        <Alert tone="warn" className="mb-5">Sign-in is not configured yet. Add {cfg.missing.join(" and ")} to <code>.env</code>, then restart.</Alert>
      )}
      <LoginForm initialError={error === "forbidden" ? "This account is not authorised." : undefined} />
    </AuthShell>
  );
}
