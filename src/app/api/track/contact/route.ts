import { cookies } from "next/headers";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/security/rate-limit";
import { requestMeta } from "@/lib/security/request";
import { adminConfig } from "@/modules/auth/credentials";
import { ADMIN_COOKIE, verifySession } from "@/modules/auth/session";
import { classifySource, deviceOf, isBot, placeFromHeaders } from "@/modules/analytics/sources";
import { visitorHash } from "@/modules/analytics/visitor";

const path = z.string().max(300).regex(/^\/[^\s]*$/);
const tag = (max: number) => z.string().max(max).optional();

/** What the website's click counter sends (src/components/site/contact-click-tracker.tsx). */
const pressSchema = z.object({
  kind: z.enum(["call", "whatsapp"]),
  page: path,
  landing: path.optional(),
  ref: tag(300),
  us: tag(100),
  um: tag(100),
  uc: tag(150),
  g: z.boolean().optional(),
  f: z.boolean().optional(),
}).strict();

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** True when the press came from someone signed in to the admin, testing their own site. */
async function fromStaff() {
  const cookie = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!cookie) return false;
  try {
    return Boolean(verifySession(cookie, adminConfig().sessionSecret));
  } catch {
    return false;
  }
}

/**
 * A press on the website's Call or WhatsApp button (Admin → Call & WhatsApp clicks). Each visitor counts once per
 * button: the row is keyed on a hash of their IP address, which is never stored. Presses from search engines, link
 * previews and people signed in to the admin aren't counted. The answer is always empty, so the page never waits on it.
 */
export async function POST(req: Request) {
  // Only this website's own pages send presses.
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return done();
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== host) return done();
    } catch {
      return done();
    }
  }
  if (!isSupabaseConfigured) return done();

  let press: z.infer<typeof pressSchema>;
  try {
    press = pressSchema.parse(JSON.parse((await req.text()).slice(0, 4000)));
  } catch {
    return new Response(null, { status: 400 });
  }
  const { ip, userAgent } = await requestMeta();
  if (isBot(userAgent) || (await fromStaff())) return done();
  const visitor = visitorHash(ip);
  if (!(await rateLimit(`press:${visitor}`, 30, 600))) return done();

  const { source, campaign, referrerHost } = classifySource(
    { referrer: press.ref, utmSource: press.us, utmMedium: press.um, utmCampaign: press.uc, gclid: press.g, fbclid: press.f },
    host,
  );
  const place = placeFromHeaders(req.headers);
  const { error } = await serviceClient().from("contact_clicks").upsert({
    kind: press.kind, visitor_hash: visitor, page: press.page, landing_page: press.landing ?? null,
    source, campaign, referrer_host: referrerHost, city: place.city, region: place.region, country: place.country,
    device: deviceOf(userAgent),
  }, { onConflict: "kind,visitor_hash", ignoreDuplicates: true });
  if (error) console.error("contact press not saved", error.message);
  return done();
}
