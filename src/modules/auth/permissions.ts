/**
 * Who can do what in the admin. Checked on the server by requireAdmin(permission) for every page, action and
 * download, and used by the menu to hide what a role can't open. Sales never receives vendor costs or profit.
 */
export type Role = "owner" | "accounts" | "sales";

export type Permission =
  | "crm" // enquiries, follow-ups, tasks, quotations, bookings, customers, vouchers, viewing documents
  | "billing" // issue invoices, credit and debit notes; record customer payments and refunds
  | "vendors" // vendors, vendor rates and comparison, vendor cost, vendor payments and settlements
  | "finance" // profit and financial reports
  | "content" // website pages, SEO, blog, media, homepage, services, FAQs, testimonials, navigation
  | "pricing" // the public fare rules, packages, airports, permits and discounts
  | "fleet" // vehicle types, vehicles, photos and the company's own vehicles
  | "system"; // settings, staff logins, email and audit logs

const MATRIX: Record<Role, readonly Permission[]> = {
  owner: ["crm", "billing", "vendors", "finance", "content", "pricing", "fleet", "system"],
  accounts: ["crm", "billing", "vendors", "finance"],
  sales: ["crm"],
};

export const ROLES: Role[] = ["owner", "accounts", "sales"];

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", accounts: "Accounts", sales: "Sales" };

export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including website content, settings and staff logins.",
  accounts: "Bookings, invoices, payments, vendors, profit and reports.",
  sales: "Enquiries, follow-ups, quotations and bookings. No vendor costs, vendor payments or profit.",
};

export function can(role: Role, permission: Permission) {
  return MATRIX[role].includes(permission);
}

export const isRole = (v: unknown): v is Role => v === "owner" || v === "accounts" || v === "sales";
