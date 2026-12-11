import type { DocView, Pair } from "./types";

// Printed text with the capitals people skip when typing on a phone. Bookings arrive as "rajakrishnan", "theni" and
// "extra km"; the PDF prints "Rajakrishnan", "Theni" and "Extra km". Only text typed entirely in lower case changes:
// anything with a capital letter in it was typed on purpose ("MG Road", "HSR Layout", "TTBooking.in") and prints as
// it is, and so do email addresses and web links.

const JOINING = new Set(["and", "of", "to", "via", "the", "near", "opp", "in", "on", "at", "for", "by", "from"]);
const isLink = (text: string) => /@|:\/\/|^www\./i.test(text);

/** Names and places: a capital at the start of each word, except joining words such as "to" and "near". */
export function properCase(text: string): string {
  if (text !== text.toLowerCase() || isLink(text)) return text;
  // A word starts at a letter that doesn't follow a letter, digit or apostrophe, so "4th" and "mary's" stay whole.
  return text.replace(/(?<![\p{L}\p{N}'’])\p{L}[\p{L}'’]*/gu, (word: string, offset: number) =>
    offset > 0 && JOINING.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1));
}

/** Descriptions, notes and terms: a capital at the start, the rest as typed. */
export function capitalise(text: string): string {
  const first = text.trimStart().split(/\s/, 1)[0] ?? "";
  return isLink(first) ? text : text.replace(/^(\s*)(\p{Ll})/u, (_m, space: string, letter: string) => space + letter.toUpperCase());
}

// Labels whose values are names or places. The labels come from the document model (supplierParty, customerParty,
// tripPairs and vehiclePairs), so stored documents print the same way as new ones.
const PARTY_NAMES = new Set(["Business name", "Company", "Contact person", "Name", "Address", "State", "Place of supply"]);
const TRIP_PLACES = new Set([
  "Starting location", "Destination and route", "Pickup location", "Drop location", "Reporting location", "Pickup address",
  "Drop address", "Destination", "Pickup", "Journey", "Driver",
]);

const partyRows = (rows: Pair[]): Pair[] => rows.map(([k, v]) => [k, PARTY_NAMES.has(k) ? properCase(v) : v]);
const tripRows = (rows: Pair[]): Pair[] => rows.map(([k, v]) => [
  k,
  TRIP_PLACES.has(k) ? properCase(v) : k === "Registration number" ? v.toUpperCase() : capitalise(v),
]);

/** The view with names, places, descriptions, notes and terms capitalised for printing. */
export function tidyView(v: DocView): DocView {
  return {
    ...v,
    supplier: { ...v.supplier, name: properCase(v.supplier.name), rows: partyRows(v.supplier.rows) },
    customer: v.customer && { ...v.customer, name: properCase(v.customer.name), rows: partyRows(v.customer.rows) },
    trip: { ...v.trip, pairs: tripRows(v.trip.pairs) },
    vehicle: tripRows(v.vehicle),
    lines: v.lines.map((l) => ({ ...l, label: capitalise(l.label), ...(l.detail ? { detail: capitalise(l.detail) } : {}) })),
    notes: v.notes.map(capitalise),
    terms: v.terms.map(capitalise),
    signatory: v.signatory && { ...v.signatory, forName: properCase(v.signatory.forName), name: properCase(v.signatory.name) },
  };
}
