/*
 * Overview analytics: types, periods and number formats shared by the server loader and the chart.
 * No database access here, so the chart (a client component) can import it.
 */
import { rupees } from "./shared";

export const RANGES = [7, 28, 90, 365] as const;
export type Range = (typeof RANGES)[number];

/** `?range=` from the URL, falling back to 28 days. */
export const parseRange = (v: unknown): Range => ((RANGES as readonly number[]).includes(Number(v)) ? (Number(v) as Range) : 28);

export type MetricKey = "leads" | "quoted" | "advance" | "completed" | "earnings";
export type Point = { date: string; value: number };
export type Metric = {
  key: MetricKey;
  label: string;
  /** What the number counts, in plain words. */
  hint: string;
  money: boolean;
  total: number;
  previous: number;
  points: Point[];
};

/** A year is shown per week so the line stays readable; shorter periods per day. */
export const stepFor = (range: Range) => (range === 365 ? 7 : 1);

export const formatValue = (n: number, money: boolean) => (money ? rupees(n) : Math.round(n).toLocaleString("en-IN"));

/** Short axis labels: ₹12K, ₹1.2L. */
export const formatAxis = (n: number, money: boolean) =>
  `${money ? "₹" : ""}${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

export const formatDay = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });

/** "12% vs previous period", with the direction for the arrow and colour. */
export function changeVs(total: number, previous: number): { dir: "up" | "down" | "same"; text: string } {
  if (!previous) return total > 0 ? { dir: "up", text: "Up from 0" } : { dir: "same", text: "Same as before" };
  const pct = Math.round(((total - previous) / previous) * 100);
  if (pct === 0) return { dir: "same", text: "Same as before" };
  return { dir: pct > 0 ? "up" : "down", text: `${Math.abs(pct)}% vs previous period` };
}
