/**
 * Starter values in Admin → Settings ("+91 00000 00000", "Update your street address…") are reminders for the
 * owner, not facts. Pages, search data and documents leave them out until the real details are saved.
 */
export const isPlaceholderPhone = (v: string | null | undefined) => !v || /^0+$/.test(v.replace(/\D/g, "").slice(-10));
export const isPlaceholderText = (v: string | null | undefined) => !v?.trim() || /update your|admin\s*→|lorem ipsum/i.test(v);

/** The address on one line (or one part per line with `sep = "\n"`): the street when it is real, then town, state and PIN. */
export function addressLine(a: { street: string; locality: string; region: string; postalCode: string }, sep = ", ") {
  return [isPlaceholderText(a.street) ? "" : a.street.trim().replace(/[\s,]+$/, ""), a.locality, [a.region, a.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(sep);
}
