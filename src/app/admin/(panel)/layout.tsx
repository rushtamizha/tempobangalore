import { AdminShell } from "@/components/admin/shell";
import { requireAdmin } from "@/modules/auth/guard";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return <AdminShell admin={admin}>{children}</AdminShell>;
}
