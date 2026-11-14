import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/tokens";
import { processOutbox } from "@/modules/email/outbox";

// Retries queued/failed emails. Emails are already sent right after each booking, enquiry and admin action
// (after() in the server actions), so this is only a safety net. Vercel calls it daily (vercel.json); any other
// scheduler can call it more often with:
//   Authorization: Bearer $CRON_SECRET
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.CRON_SECRET || !safeEqual(auth, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await processOutbox(50);
  return NextResponse.json(result);
}
