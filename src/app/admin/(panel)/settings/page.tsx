import { PageTitle } from "@/components/admin/ui";
import { BookingSettingsForm, SiteSettingsForm } from "@/components/admin/settings-form";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { demoBookingSettings, demoSettings } from "@/modules/content/demo";
import type { BookingSettings, SiteSettings } from "@/modules/content/types";

export default async function SettingsPage() {
  await requireAdmin("system");
  const { data } = await serviceClient().from("settings").select("key, value").in("key", ["site", "booking"]);
  const get = (k: string) => data?.find((r) => r.key === k)?.value;
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <PageTitle title="Settings" description="Business details, contact info and booking rules shown across the site." />
      <SiteSettingsForm initial={{ ...demoSettings, ...(get("site") as Partial<SiteSettings>) }} />
      <BookingSettingsForm initial={{ ...demoBookingSettings, ...(get("booking") as Partial<BookingSettings>) }} />
      <section className="panel space-y-2 p-4 sm:p-5 text-sm">
        <h2 className="text-[15px] font-semibold">Security & operations</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Admin access: <code>ADMIN_EMAIL</code> and <code>ADMIN_PASSWORD_HASH</code> set on the host. Create the hash with <code>npm run admin:hash</code>.</li>
          <li>Emails are sent right after each booking; <code>/api/cron/email-outbox</code> retries any that failed once a day.</li>
          <li>Database backups: enable Supabase Point-in-Time Recovery (see README → Backups).</li>
        </ul>
      </section>
    </div>
  );
}
