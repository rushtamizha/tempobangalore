import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/modules/auth/guard";
import { audit } from "@/modules/admin/audit";
import { toCsv } from "@/modules/admin/data";
import type { ResourceDef } from "@/modules/admin/resources";

const cols = ["reference", "status", "trip_type", "start_at", "end_at", "guest_name", "guest_phone", "contact_email", "pickup_address", "fare_total", "is_custom_quote", "coupon_code"];

export async function GET() {
  const admin = await requireAdmin("admin");
  const { data } = await serviceClient().from("bookings").select(cols.join(",")).order("created_at", { ascending: false }).limit(10_000);
  const def = { fields: cols.map((name) => ({ name, label: name, type: "text" })) } as unknown as ResourceDef;
  await audit(admin, "export", "bookings", null, { count: data?.length ?? 0 });
  return new NextResponse(toCsv(def, (data ?? []) as unknown as Record<string, unknown>[]), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookings-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
