import { NewBookingForm } from "@/components/admin/crm/new-booking-form";
import { RecordHeader } from "@/components/admin/ui";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { getAirports, getSettings } from "@/modules/content/queries";

export const metadata = { title: "New booking" };

export default async function NewBookingPage() {
  await requireAdmin("crm");
  const [{ data: models }, airports, { booking }] = await Promise.all([
    serviceClient().from("vehicle_models").select("id, name, seats").order("sort_order"),
    getAirports().catch(() => []),
    getSettings(),
  ]);
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <RecordHeader back={{ href: "/admin/bookings", label: "Bookings" }} title="New booking"
        subtitle="For bookings taken by phone, WhatsApp or in person. The customer is found by mobile number or added." />
      <NewBookingForm models={models ?? []} airports={airports} packages={booking.localPackages} />
    </div>
  );
}
