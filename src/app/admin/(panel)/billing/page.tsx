import { BillingForm } from "@/components/admin/crm/billing-form";
import { PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/auth/guard";
import { getBillingSettings } from "@/modules/crm/server/billing";

export const metadata = { title: "Billing details" };

export default async function BillingPage() {
  await requireAdmin("system");
  return (
    <div className="max-w-4xl">
      <PageTitle title="Billing details" description="Business, GST and bank details for invoices. Saved changes apply to documents issued from now on; issued ones keep what they printed." />
      <BillingForm initial={await getBillingSettings()} />
    </div>
  );
}
