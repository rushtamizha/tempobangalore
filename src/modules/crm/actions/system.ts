"use server";

import { revalidatePath } from "next/cache";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { getSettings } from "@/modules/content/queries";
import { processOutbox } from "@/modules/email/outbox";
import { documentEmail } from "@/modules/email/templates";
import { ownerNotifyEmail } from "@/modules/email/notify";
import { fail, type Result } from "../server/common";

/** Send one email now and report what the provider said, so the owner can see whether email works. */
export async function sendTestEmailAction(): Promise<Result<{ status: string; error: string | null; to: string }>> {
  const admin = await requireAdmin("system");
  const to = ownerNotifyEmail() ?? admin.email;
  const { site } = await getSettings();
  const mail = documentEmail({
    siteName: site.name, title: "Test email", name: admin.name, intro: "If you can read this, emails from the website reach this inbox.",
    rows: [["Sent from", "Admin dashboard"], ["Time", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })]],
    linkLabel: "Open the admin", url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/admin`, supportPhone: site.phone,
  });
  const db = serviceClient();
  const { data, error } = await db.from("email_outbox").insert({ dedupe_key: `test:${Date.now()}`, template: "test", to_email: to, subject: mail.subject, html: mail.html }).select("id").single();
  if (error || !data) return fail("Could not queue the test email.");
  await processOutbox(10).catch(() => null);
  const { data: row } = await db.from("email_outbox").select("status, last_error").eq("id", data.id).single();
  await audit(admin, "test_email", "email_outbox", data.id, { to, status: row?.status });
  return { ok: true, data: { status: row?.status ?? "queued", error: row?.last_error ?? null, to } };
}

/** Delete every booking, enquiry, quotation, document and payment marked as test, and the TEST- number series. */
export async function purgeTestDataAction(): Promise<Result<{ removed: number }>> {
  const admin = await requireAdmin("system");
  const { data, error } = await serviceClient().rpc("purge_test_data");
  if (error) return fail("Could not remove the test data.");
  await audit(admin, "purge_test_data", "bookings", null, { removed: data });
  revalidatePath("/admin");
  return { ok: true, data: { removed: Number(data ?? 0) } };
}
