"use server";

import { after } from "next/server";
import { ownerNotifyEmail } from "@/modules/email/notify";
import { cookies } from "next/headers";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { serviceClient } from "@/lib/supabase/admin";
import { checkBot } from "@/lib/security/bot";
import { rateLimit } from "@/lib/security/rate-limit";
import { requestMeta } from "@/lib/security/request";
import { hashToken, newToken } from "@/lib/security/tokens";
import { absoluteUrl } from "@/lib/utils";
import { getFleet, getSettings } from "@/modules/content/queries";
import { bookingAdminEmail, bookingCustomerEmail, enquiryAdminEmail } from "@/modules/email/templates";
import { processOutbox } from "@/modules/email/outbox";
import { sendTelegramAlert } from "@/modules/telegram/alerts";
import { bookingAlert, enquiryAlert } from "@/modules/telegram/format";
import { journeyWindow, pickupAddressOf } from "./describe";
import { bookingRequestSchema, enquirySchema, journeySchema } from "./schemas";
import { ENQUIRY_COOKIE, getEnquirySession, quoteModel } from "./service";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; redirectTo?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function fieldErrors(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

const notConfigured: ActionResult = { ok: false, error: "Online booking is temporarily unavailable. Please call us to book." };

const flushEmails = () =>
  after(async () => {
    try {
      await processOutbox(10);
    } catch (e) {
      console.error("outbox flush failed", e);
    }
  });

/** Step 2 → save enquiry (lead), notify admin once, then continue to results. */
export async function submitEnquiry(raw: unknown): Promise<ActionResult> {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error) };
  if (!isSupabaseConfigured) return notConfigured;
  const input = parsed.data;
  const { ip, userAgent } = await requestMeta();

  const botError = await checkBot(input, ip);
  if (botError) return { ok: false, error: botError };
  if (!(await rateLimit(`enquiry:${ip ?? "unknown"}`, 8, 600))) {
    return { ok: false, error: "Too many requests. Please wait a few minutes and try again." };
  }

  const { categories } = await getFleet();
  const category = input.categorySlug ? categories.find((c) => c.slug === input.categorySlug) : undefined;
  const token = newToken();
  const pickupAddress = input.pickupAddress || pickupAddressOf(input.journey);
  const mail = enquiryAdminEmail({
    name: input.fullName, phone: input.phone, email: input.email ?? "", journey: input.journey, category: category?.name,
    capacity: input.capacity, notes: input.notes || undefined,
    adminUrl: absoluteUrl("/admin/enquiries"),
  });

  const { data: saved, error } = await serviceClient().rpc("create_enquiry", {
    p: {
      idempotency_key: input.idempotencyKey,
      full_name: input.fullName,
      phone: input.phone,
      email: input.email ?? "",
      access_token_hash: hashToken(token),
      trip_type: input.journey.tripType,
      journey: input.journey,
      category_id: category?.id ?? null,
      capacity: input.capacity ?? null,
      pickup_address: pickupAddress,
      notes: input.notes ?? null,
      ip,
      user_agent: userAgent,
    },
    p_admin_email: ownerNotifyEmail(),
    p_email_subject: mail.subject,
    p_email_html: mail.html,
  });
  if (error) {
    // A repeated click with the same idempotency key returns the existing enquiry; only real failures land here.
    console.error("create_enquiry failed", error.message);
    return { ok: false, error: "We couldn't save your details. Please try again." };
  }

  (await cookies()).set(ENQUIRY_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86_400,
  });
  flushEmails();
  // Telegram alert for a new enquiry only: a repeated click returns the same enquiry with created = false.
  const enquiry = (saved as { enquiry_id: string; created: boolean }[] | null)?.[0];
  if (enquiry?.created) {
    after(async () => {
      const { site } = await getSettings();
      await sendTelegramAlert(enquiryAlert({
        siteName: site.name, name: input.fullName, phone: input.phone, email: input.email ?? "", journey: input.journey,
        category: category?.name, capacity: input.capacity, notes: input.notes || undefined,
        adminUrl: absoluteUrl(`/admin/enquiries/${enquiry.enquiry_id}`),
      }));
    });
  }
  const params = new URLSearchParams();
  if (category) params.set("class", category.slug);
  if (input.capacity) params.set("seats", String(input.capacity));
  return { ok: true, redirectTo: `/book/results${params.size ? `?${params}` : ""}` };
}

/** "Update Search" on the results page — edits the journey on the guest's own enquiry. */
export async function updateSearch(raw: unknown): Promise<ActionResult> {
  const parsed = journeySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error) };
  const session = await getEnquirySession();
  if (!session) return { ok: false, error: "Your session expired. Please start a new search." };
  const { error } = await serviceClient().from("enquiries")
    .update({ journey: parsed.data, trip_type: parsed.data.tripType })
    .eq("id", session.id);
  if (error) return { ok: false, error: "Could not update your search" };
  return { ok: true };
}

/** Step 4 → create the booking request transactionally with an immutable fare snapshot. */
export async function submitBooking(raw: unknown): Promise<ActionResult> {
  const parsed = bookingRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields", fieldErrors: fieldErrors(parsed.error) };
  if (!isSupabaseConfigured) return notConfigured;
  const input = parsed.data;
  const { ip } = await requestMeta();

  const botError = await checkBot(input, ip);
  if (botError) return { ok: false, error: botError };
  if (!(await rateLimit(`booking:${ip ?? "unknown"}`, 5, 600))) {
    return { ok: false, error: "Too many booking attempts. Please wait a few minutes." };
  }

  const session = await getEnquirySession();
  if (!session) return { ok: false, error: "Your session expired. Please start your booking again." };
  const journey = journeySchema.safeParse(session.journey);
  if (!journey.success) return { ok: false, error: "Your trip dates are no longer valid. Please update your search." };

  const { models } = await getFleet();
  const model = models.find((m) => m.slug === input.modelSlug && m.availability !== "hidden");
  if (!model) return { ok: false, error: "This vehicle is no longer available. Please choose another." };

  // Recalculate on the server — never trust a browser-submitted price.
  const fare = await quoteModel(journey.data, model, { couponCode: input.couponCode || null });
  if (input.couponCode && fare.couponError) {
    return { ok: false, error: fare.couponError, fieldErrors: { couponCode: fare.couponError } };
  }

  const { site } = await getSettings();
  const viewToken = newToken();
  const window = journeyWindow(journey.data);
  const contactEmail = input.contactEmail ?? "";
  const emailData = {
    siteName: site.name, guestName: session.guest.fullName, phone: session.guest.phone, contactEmail,
    vehicleName: model.name, journey: journey.data, fare,
    viewUrl: "", cancellationTerms: site.cancellationTerms, supportPhone: site.phone,
  };
  // Reference is generated in the DB, so the view URL is built with a placeholder the DB replaces.
  const viewUrl = `${absoluteUrl("/booking/")}{{REFERENCE}}?t=${viewToken}`;
  const customer = bookingCustomerEmail({ ...emailData, viewUrl });
  const admin = bookingAdminEmail({ ...emailData, viewUrl, adminUrl: absoluteUrl("/admin/bookings?status=new") });

  // A guest who left no email gets the status page and a phone call; nothing is queued for them.
  const emails = contactEmail ? [{ key: "booking-customer:{{ID}}", template: "booking_customer", to: contactEmail, ...customer }] : [];
  const notifyTo = ownerNotifyEmail();
  if (notifyTo) emails.push({ key: "booking-admin:{{ID}}", template: "booking_admin", to: notifyTo, ...admin });

  const { data, error } = await serviceClient().rpc("create_booking", {
    p: {
      idempotency_key: input.idempotencyKey,
      view_token_hash: hashToken(viewToken),
      lead_id: session.leadId,
      enquiry_id: session.id,
      model_id: model.id,
      trip_type: journey.data.tripType,
      journey: journey.data,
      start_at: window.start,
      end_at: window.end,
      guest_name: session.guest.fullName,
      guest_phone: session.guest.phone,
      contact_email: contactEmail,
      pickup_address: session.pickupAddress,
      notes: session.notes,
      coupon_code: fare.kind === "priced" && fare.discount?.code ? fare.discount.code : null,
      discount_id: fare.kind === "priced" && fare.discount?.code ? fare.discount.id : null,
      fare_snapshot: { fare, vehicle: { id: model.id, name: model.name, seats: model.seats }, capturedAt: new Date().toISOString() },
      fare_total: fare.kind === "priced" ? fare.total : null,
      is_custom_quote: fare.kind === "quote",
      passengers: input.passengers.map((p) => ({ full_name: p.fullName, age: p.age ?? null })),
      ip,
      emails,
    },
  });
  if (error || !data?.[0]) {
    if (error?.message.includes("COUPON_EXHAUSTED")) return { ok: false, error: "This coupon has just run out. Remove it to continue." };
    console.error("create_booking failed", error?.message);
    return { ok: false, error: "We couldn't submit your booking. Please try again." };
  }
  const row = data[0] as { booking_id: string; reference: string; created: boolean };
  if (!row.created) {
    // Duplicate submit (double click / retry): the view token we just generated doesn't match the stored one.
    return { ok: false, error: `This booking was already submitted (ref ${row.reference}). Call us if you need the status link again.` };
  }
  flushEmails();
  const alert = bookingAlert({
    siteName: site.name, reference: row.reference, name: session.guest.fullName, phone: session.guest.phone, email: contactEmail,
    vehicle: model.name, journey: journey.data, fareTotal: fare.kind === "priced" ? fare.total : null,
    coupon: fare.kind === "priced" ? fare.discount?.code ?? null : null, adminUrl: absoluteUrl(`/admin/bookings/${row.booking_id}`),
  });
  after(() => sendTelegramAlert(alert));
  return { ok: true, redirectTo: `/booking/${row.reference}?t=${viewToken}&new=1` };
}

/** Re-price on the server with a coupon so the review page can show the discounted breakdown. */
export async function previewFare(raw: unknown): Promise<ActionResult<import("@/modules/fares/engine").FareResult>> {
  const parsed = z.object({ modelSlug: z.string().max(80), couponCode: z.string().trim().toUpperCase().max(30).regex(/^[A-Z0-9-]*$/) }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid coupon code" };
  const { ip } = await requestMeta();
  if (isSupabaseConfigured && !(await rateLimit(`coupon:${ip ?? "unknown"}`, 20, 600))) return { ok: false, error: "Too many attempts" };
  const session = await getEnquirySession();
  const journey = session && journeySchema.safeParse(session.journey);
  if (!journey?.success) return { ok: false, error: "Your session expired. Please start again." };
  const model = (await getFleet()).models.find((m) => m.slug === parsed.data.modelSlug && m.availability !== "hidden");
  if (!model) return { ok: false, error: "Vehicle not available" };
  const fare = await quoteModel(journey.data, model, { couponCode: parsed.data.couponCode || null });
  if (fare.couponError) return { ok: false, error: fare.couponError };
  return { ok: true, data: fare };
}
