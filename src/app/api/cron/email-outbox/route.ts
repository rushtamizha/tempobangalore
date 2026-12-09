import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/tokens";
import { sweepUnusedUploads } from "@/modules/admin/media-cleanup";
import { processOutbox } from "@/modules/email/outbox";

// Retries queued/failed emails. Emails are already sent right after each booking, enquiry and admin action
// (after() in the server actions), so this is only a safety net. It also deletes uploaded images that no page,
// vehicle or setting has shown for two days. Vercel calls it daily (vercel.json); any other scheduler can call it
// more often with:
//   Authorization: Bearer $CRON_SECRET
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.CRON_SECRET || !safeEqual(auth, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await processOutbox(50);
  const imagesDeleted = await sweepUnusedUploads().catch((e) => {
    console.error("Image sweep failed", e instanceof Error ? e.message : e);
    return 0;
  });
  return NextResponse.json({ ...result, imagesDeleted });
}
