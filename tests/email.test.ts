import { describe, expect, it } from "vitest";
import { backoffMinutes, deliver, type OutboxRow } from "@/modules/email/outbox";
import { bookingCustomerEmail, enquiryAdminEmail } from "@/modules/email/templates";

const row: OutboxRow = { id: "e1", to_email: "g@example.com", subject: "s", html: "<p>h</p>", text_body: null, attempts: 1, max_attempts: 6 };
const now = new Date("2026-11-03T10:00:00Z");

describe("email outbox delivery", () => {
  it("marks sent with provider id", async () => {
    const r = await deliver(row, async (m) => { expect(m.idempotencyKey).toBe("outbox-e1"); return { id: "re_123" }; }, now);
    expect(r).toMatchObject({ status: "sent", provider_id: "re_123" });
  });

  it("keeps failed emails queued for retry with exponential backoff", async () => {
    const r = await deliver({ ...row, attempts: 3 }, async () => { throw new Error("rate limited"); }, now);
    expect(r.status).toBe("failed");
    expect(r.last_error).toBe("rate limited");
    expect(new Date((r as { next_attempt_at: string }).next_attempt_at).getTime() - now.getTime()).toBe(16 * 60_000);
  });

  it("dead-letters after max attempts and never throws", async () => {
    const r = await deliver({ ...row, attempts: 6 }, async () => { throw new Error("boom"); }, now);
    expect(r.status).toBe("dead");
  });

  it("defers when provider is not configured (booking still saved)", async () => {
    const r = await deliver(row, null, now);
    expect(r).toMatchObject({ status: "failed", last_error: "Email provider not configured" });
  });

  it("caps backoff", () => {
    expect(backoffMinutes(1)).toBe(1);
    expect(backoffMinutes(10)).toBe(360);
  });

  it("escapes user content in templates", () => {
    const m = enquiryAdminEmail({ name: "<script>x</script>", phone: "+919876543210", email: "a@b.co", journey: { tripType: "local", pickup: { label: "<img src=x>" }, packageKey: "8-80", pickupAt: "2026-12-01T09:00" }, pickupAddress: "x", adminUrl: "https://ttbooking.in/admin" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<img src=x>");
    const b = bookingCustomerEmail({ siteName: "T", guestName: "A", phone: "p", contactEmail: "a@b.co", vehicleName: "V", journey: { tripType: "local", pickup: { label: "x y z" }, packageKey: "8-80", pickupAt: "2026-12-01T09:00" }, fare: { kind: "quote", reason: "r", couponError: null, calculatedAt: "" }, pickupAddress: "x", passengers: 1, viewUrl: "https://x/booking/{{REFERENCE}}?t=1", cancellationTerms: "c", supportPhone: "1" });
    expect(b.subject).toContain("{{REFERENCE}}");
    expect(b.html).toContain("/booking/{{REFERENCE}}");
  });
});
