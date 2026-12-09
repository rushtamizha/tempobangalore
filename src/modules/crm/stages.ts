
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

/** The steps the blue button at the top of a booking runs, in order. */
export type FlowStepKey =
  | "quotation" | "advance" | "advance_invoice" | "assign" | "start" | "complete" | "final_invoice" | "balance" | "pay_vendor"
  | "pay_driver" | "close";

/** The progress card's "Next" line while the blue button at the top of the booking runs the step. */
export const FLOW_NEXT: Record<FlowStepKey, string> = {
  quotation: "Make the quotation with the blue Create quotation button at the top.",
  advance: "Collect the advance with the blue Collect advance button at the top. It shows the customer a UPI QR code.",
  advance_invoice: "Send the advance invoice and the booking voucher with the blue Send invoice button at the top.",
  assign: "Assign the vehicle and driver with the blue Assign vehicle button at the top.",
  start: "On the day of travel, start the trip with the blue Start trip button at the top.",
  complete: "When the trip ends, complete it with the blue Complete trip button at the top.",
  final_invoice: "Send the final invoice with the blue Send final invoice button at the top.",
  balance: "Collect the balance with the blue Collect balance button at the top.",
  pay_vendor: "Pay the vendor with the blue Pay vendor button at the top.",
  pay_driver: "Pay the driver with the Pay driver button at the top.",
  close: "Check the profit, then close the booking with the blue Close booking button at the top.",
};
