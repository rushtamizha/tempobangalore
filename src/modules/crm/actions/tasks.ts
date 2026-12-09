"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { fail, invalid, refreshBooking, type Result } from "../server/common";

const id = z.string().uuid();

const taskSchema = z.object({
  id: id.nullable(),
  title: z.string().trim().min(3, "Say what needs doing").max(200),
  notes: z.string().trim().max(1000).default(""),
  kind: z.enum(["follow_up", "call", "payment", "document", "other"]),
  priority: z.enum(["normal", "high"]),
  dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).or(z.literal("")),
  assignedTo: id.nullable(),
  enquiryId: id.nullable(),
  bookingId: id.nullable(),
}).strict();

export async function saveTaskAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = taskSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const v = p.data;
  const fields = {
    title: v.title, notes: v.notes || null, kind: v.kind, priority: v.priority,
    due_at: v.dueAt ? new Date(`${v.dueAt}:00+05:30`).toISOString() : null,
    assigned_to: v.assignedTo ?? admin.id, enquiry_id: v.enquiryId, booking_id: v.bookingId,
  };
  const db = serviceClient();
  const { data, error } = v.id
    ? await db.from("tasks").update(fields).eq("id", v.id).select("id").single()
    : await db.from("tasks").insert({ ...fields, created_by: admin.email }).select("id").single();
  if (error || !data) return fail("Could not save the task.");
  await audit(admin, v.id ? "update" : "create", "tasks", data.id, { title: v.title });
  refreshBooking(v.bookingId);
  if (v.enquiryId) revalidatePath(`/admin/enquiries/${v.enquiryId}`);
  revalidatePath("/admin/tasks");
  return { ok: true, id: data.id };
}

export async function setTaskDoneAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("crm");
  const p = z.object({ id, done: z.boolean() }).strict().safeParse(raw);
  if (!p.success) return fail("Invalid request.");
  const { data, error } = await serviceClient().from("tasks").update(
    p.data.done ? { status: "done", completed_at: new Date().toISOString(), completed_by: admin.email } : { status: "open", completed_at: null, completed_by: null },
  ).eq("id", p.data.id).select("booking_id, enquiry_id").maybeSingle();
  if (error || !data) return fail("Could not update the task.");
  await audit(admin, p.data.done ? "complete" : "reopen", "tasks", p.data.id, null);
  refreshBooking(data.booking_id);
  if (data.enquiry_id) revalidatePath(`/admin/enquiries/${data.enquiry_id}`);
  revalidatePath("/admin/tasks");
  return { ok: true };
}

/** Delete a task for good, e.g. one added by mistake. Done tasks can simply stay done. */
export async function deleteTaskAction(taskId: string): Promise<Result> {
  const admin = await requireAdmin("crm");
  if (!id.safeParse(taskId).success) return fail("Invalid task.");
  const { data, error } = await serviceClient().from("tasks").delete().eq("id", taskId).select("title, booking_id, enquiry_id").maybeSingle();
  if (error) return fail("Could not delete the task.");
  if (!data) return fail("This task is already deleted.");
  await audit(admin, "delete", "tasks", taskId, { title: data.title });
  refreshBooking(data.booking_id);
  if (data.enquiry_id) revalidatePath(`/admin/enquiries/${data.enquiry_id}`);
  revalidatePath("/admin/tasks");
  return { ok: true };
}
