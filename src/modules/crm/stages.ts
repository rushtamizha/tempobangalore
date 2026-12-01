/*
 * The 13-step workflow, from enquiry to profit. Shared by each booking's progress card and the Overview board,
 * so both name the steps and the next action the same way.
 */

/** The steps in the owner's own words, for section titles. BOOKING_STAGES in ./shared has the short names. */
export const STAGE_TITLES = [
  "Enquiry", "Customer follow-up", "Quotation", "Customer confirmation", "Advance payment invoice", "Booking confirmation voucher",
  "Vendor assignment", "Vehicle and driver assignment", "Trip execution", "Trip completion", "Final collection", "Vendor settlement",
  "Profit calculation",
] as const;

export const STAGE_PHASES = [
  { name: "Sales", steps: [0, 1, 2, 3] },
  { name: "Billing", steps: [4, 5] },
  { name: "Operations", steps: [6, 7, 8, 9] },
  { name: "Closing", steps: [10, 11, 12] },
] as const;

/**
 * What to do at each step. On a booking, `tab` is where it happens and `action` names the button that goes there;
 * steps without a tab use the status buttons at the top of the booking.
 */
export const STAGE_NEXT: Record<number, { text: string; tab?: string; action?: string }> = {
  0: { text: "Call or WhatsApp the customer, then mark them as contacted." },
  1: { text: "Follow up with the customer, then send a quotation." },
  2: { text: "Send the customer a quotation." },
  3: { text: "Confirm the booking once the customer agrees the trip and price." },
  4: { text: "Issue the advance invoice and record the advance.", tab: "documents", action: "Issue advance invoice" },
  5: { text: "Send the booking confirmation voucher to the customer.", tab: "documents", action: "Send booking voucher" },
  6: { text: "Choose a vendor, or one of our own vehicles and a driver.", tab: "details", action: "Assign vendor or vehicle" },
  7: { text: "Add the vehicle and driver, save, then mark the vehicle assigned.", tab: "details", action: "Add vehicle and driver" },
  8: { text: "Start the trip on the day of travel." },
  9: { text: "Mark the trip completed when it ends." },
  10: { text: "Issue the final invoice and record the final payment.", tab: "documents", action: "Issue final invoice" },
  11: { text: "Pay the vendor or driver what's still owed.", tab: "money", action: "Pay the vendor" },
  12: { text: "Check the profit, then mark the booking settled.", tab: "money", action: "Check profit and settle" },
};
