import { PageTitle } from "@/components/admin/ui";
import { SiteSettingsForm } from "@/components/admin/settings-form";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { demoSettings } from "@/modules/content/demo";
import type { SiteSettings } from "@/modules/content/types";

export default async function SettingsPage() {
  await requireAdmin("system");
  const { data } = await serviceClient().from("settings").select("value").eq("key", "site").maybeSingle();
  // The form is the last thing on the page, so its Save bar stays at the bottom of the screen.
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <PageTitle title="Settings" description="Business details and contact info shown across the site." />
      <SiteSettingsForm initial={{ ...demoSettings, ...(data?.value as Partial<SiteSettings> | undefined) }} />
    </div>
  );
}
