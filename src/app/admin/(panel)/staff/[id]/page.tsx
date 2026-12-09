import { RecordHeader } from "@/components/admin/ui";
import { notFound } from "next/navigation";
import { DeleteRecord } from "@/components/admin/crm/delete-record";
import { StaffForm } from "@/components/admin/crm/staff-form";
import { serviceClient } from "@/lib/supabase/admin";
import { staffImpact } from "@/modules/admin/in-use";
import { deleteStaff, type StaffInput } from "@/modules/admin/staff-actions";
import { requireAdmin } from "@/modules/auth/guard";
import { isRole, ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata = { title: "Staff login" };

export default async function StaffEditor({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin("system");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const staff = isNew ? null : (await serviceClient().from("staff_users").select("id, full_name, email, phone, role, is_active").eq("id", id).maybeSingle()).data;
  if (!isNew && !staff) notFound();
  const impact = staff ? await staffImpact(staff.id) : null;

  const initial: StaffInput = staff
    ? { full_name: staff.full_name, email: staff.email, phone: staff.phone ?? "", role: isRole(staff.role) ? staff.role : "sales", is_active: staff.is_active, password: "" }
    : { full_name: "", email: "", phone: "", role: "sales", is_active: true, password: "" };

  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/staff", label: "Staff" }} title={staff ? staff.full_name : "Add staff"}
        status={staff ? { tone: staff.is_active ? "green" : "slate", label: staff.is_active ? "Active" : "Not active" } : undefined}
        subtitle={staff ? `${isRole(staff.role) ? ROLE_LABEL[staff.role] : staff.role} · ${staff.email}` : "Add a team member and choose what they can see and change."}
        actions={staff ? (
          <DeleteRecord noun="login" name={staff.full_name} impact={impact} action={deleteStaff.bind(null, staff.id)} doneHref="/admin/staff"
            blocked={staff.id === admin.id ? "This is your own login. Another owner can delete it." : null}
            description="They can't sign in any more. What they did stays in the audit log. To stop their access for now, switch off Can sign in instead." />
        ) : undefined} />
      <StaffForm id={staff ? staff.id : null} initial={initial} />
    </div>
  );
}
