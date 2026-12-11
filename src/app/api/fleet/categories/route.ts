import { NextResponse, type NextRequest } from "next/server";
import { categoryCardData } from "@/modules/content/category-cards";
import { getFleet, getPricing } from "@/modules/content/queries";

/** Most cards one request returns. */
const MAX_LIMIT = 12;

function whole(raw: string | null, fallback: number, min: number, max: number) {
  const n = Number(raw);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * The next vehicle-type cards for the home page's row, which asks for them as it nears its end:
 * GET /api/fleet/categories?from=3&limit=3. Public data only (published categories and their published fares),
 * from the same cached queries the pages use, so shared caches may keep it for a while.
 */
export async function GET(req: NextRequest) {
  const from = whole(req.nextUrl.searchParams.get("from"), 0, 0, 1000);
  const limit = whole(req.nextUrl.searchParams.get("limit"), 3, 1, MAX_LIMIT);
  const [{ categories, models }, pricing] = await Promise.all([getFleet(), getPricing()]);
  const cards = categories.slice(from, from + limit).map((c) => categoryCardData(c, models, pricing));
  return NextResponse.json(
    { cards, total: categories.length },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=3600" } },
  );
}
