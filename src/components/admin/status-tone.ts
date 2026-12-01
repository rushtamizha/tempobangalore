/**
 * One colour per meaning for every status badge in the admin:
 * amber waits on us or is limited, blue is under way, green is done, red stopped or failed, grey is inactive.
 */
export type StatusTone = "amber" | "brand" | "green" | "red" | "slate";

const TONES: Record<string, StatusTone> = {
  // Waiting on us, or limited
  new: "amber", pending_confirmation: "amber", maintenance: "amber", enquiry_only: "amber",
  // Under way
  contacted: "brand", quoted: "brand", confirmed: "brand", assigned: "brand", in_progress: "brand",
  queued: "brand", sending: "brand", preview: "brand",
  // Done
  converted: "green", accepted: "green", completed: "green", issued: "green", sent: "green",
  published: "green", active: "green", available: "green", subscribed: "green",
  // Stopped or failed
  closed: "red", spam: "red", cancelled: "red", declined: "red", rejected: "red", expired: "red",
  failed: "red", dead: "red",
  // Inactive
  draft: "slate", unpublished: "slate", hidden: "slate", retired: "slate", unsubscribed: "slate",
};

/** A sent quotation still waits on the customer, so it shows as under way. */
const QUOTATION_TONES: Record<string, StatusTone> = { sent: "brand" };

export function statusTone(status: string | null | undefined, kind?: "quotation"): StatusTone {
  if (!status) return "slate";
  return (kind === "quotation" ? QUOTATION_TONES[status] : undefined) ?? TONES[status] ?? "slate";
}
