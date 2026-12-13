import { BookOpen, Building2, CalendarX2, FileText, Phone, ReceiptIndianRupee, ShieldCheck, type LucideIcon } from "lucide-react";

/** The icon of each company page and policy (src/modules/content/site-links.ts). */
export const LINK_ICONS: Record<string, LucideIcon> = {
  "/about": Building2,
  "/contact": Phone,
  "/blog": BookOpen,
  "/pricing-policy": ReceiptIndianRupee,
  "/cancellation-policy": CalendarX2,
  "/terms": FileText,
  "/privacy-policy": ShieldCheck,
};
