import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffForm } from "@/components/admin/crm/staff-form";
import { serviceClient } from "@/lib/supabase/admin";
import type { StaffInput } from "@/modules/admin/staff-actions";
import { requireAdmin } from "@/modules/auth/guard";
import { isRole } from "@/modules/auth/permissions";

export const metadata = { title: "Staff login" };

export default async function StaffEditor({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("system");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const staff = isNew ? null : (await serviceClient().from("staff_users").select("id, full_name, email, phone, role, is_active").eq("id", id).maybeSingle()).data;
  if (!isNew && !staff) notFound();

  const initial: StaffInput = staff
    ? { full_name: staff.full_name, email: staff.email, phone: staff.phone ?? "", role: isRole(staff.role) ? staff.role : "sales", is_active: staff.is_active, password: "" }
    : { full_name: "", email: "", phone: "", role: "sales", is_active: true, password: "" };

  return (
    <div className="max-w-3xl space-y-4 sm:space-y-5">
      <div>
        <Link href="/admin/staff" className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-600 sm:text-sm">← Staff</Link>
        <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{staff ? staff.full_name : "Add staff"}</h1>
      </div>
      <StaffForm id={staff ? staff.id : null} initial={initial} />
    </div>
  );
}
