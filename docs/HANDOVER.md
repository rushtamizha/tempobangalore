# TTBooking.in admin CRM: handover

This covers the admin-side CRM added on top of the website. The public site, its SEO pages and the online booking flow are unchanged. For hosting the site itself, see `DEPLOY.md`.

## 1. Status

**Finished in code and tested** (unit tests, a real-Postgres workflow test and sample PDFs, see section 9):

| Module | Where in the admin |
|---|---|
| Staff logins with roles (owner, accounts, sales) | System → Staff |
| Enquiries with plain fields, follow-up dates, owner of each lead, lost reason | Operations → Enquiries |
| Quotations: pick the customer from the open follow-ups or type them in; PDF, email and WhatsApp; one click to turn into a booking | Operations → Quotations |
| Bookings taken by phone, WhatsApp or in person | Bookings → New booking |
| Booking screen: 13-step progress, status changes, billing details, trip details per service type, vendor, vehicle and driver, kilometre log, extra charges, notes | Bookings → open a booking |
| Vendors, each with their vehicles and rates on one page; drivers (vendors' and our own) | Accounts → Vendors, Accounts → Drivers. Our own vehicles: Fleet → Our vehicles |
| Choosing the vendor by price when assigning a trip (lowest first), then their vehicle and a driver; trip details to the vendor and driver on WhatsApp | Booking → Details → Vendor, vehicle and driver |
| Customer payments, receipts, refunds, voiding | On each booking; list under Accounts → Payments |
| Vendor payments and what each vendor is owed | On each booking; Accounts → Vendor payments |
| Invoices for the advance, for part payments and for the final balance; proforma invoices; credit and debit notes | On each booking (Documents → Create invoice); Accounts → Invoices shows everything waiting to be invoiced |
| Booking vouchers | On each booking, under Documents |
| Cancellation with reason and charge, refunds | Status panel and Payments on each booking |
| Profit per booking and settlement | Money panel on each booking; Accounts → Reports |
| Tasks and follow-ups | Operations → Tasks and follow-ups; also on bookings and enquiries |
| Reports: invoiced, GST, money received, profit, enquiry conversion, sources, staff, money still to collect, CSV export | Accounts → Reports |
| Billing details (business, GST, numbering, bank and UPI, terms) | System → Billing details |
| Dashboard: today's follow-ups and tasks, money to collect, go-live checklist, email test | Overview |

**Live database (done 25 Nov 2026).** Three migrations are applied to project `jursvuaujorvtwccydpc`: `20261125000004_crm_statuses`, `20261125000005_crm` and `20261125000006_advisor_fixes`. Checked on the live database:

- All CRM tables exist with row-level security forced, and the public key can't read them. The website's public reads still work.
- The workflow test (`tests/sql/crm_live_smoke.sql`) passed inside a transaction that was rolled back, so nothing was left behind.
- Every query the admin screens use was run read-only against the live schema. One broken query on the invoice page (credit notes) was found and fixed.
- Supabase's advisors: all warnings fixed except the two extensions in the public schema, left on purpose (see the migration). The remaining notices are informational: private tables with no policies (intended) and new indexes not used yet.

**Content fixed on the live site the same day:**

- The 6 sample testimonials ("[Sample] …") and 6 sample partner logos are unpublished. They are kept, not deleted, so they can be edited into real ones or republished from the admin.
- The test booking `TIB26110401001` ("Test Booking") and its 2 enquiries are flagged as test data. After deploying, remove them with Overview → Remove test data.
- One enquiry from "sfvdfgvd" looks like a test too. Check it and close it as spam if so.

**Still to do:**

0. Email has never worked: all 24 emails queued between 4 and 25 Nov failed with "Email provider not configured". Add `RESEND_API_KEY` and an `EMAIL_FROM` on a domain verified in Resend, in the hosting settings and in `.env`. Before that, decide whether the 24 old emails should still go out: once the key exists, the ones with retries left would be sent days late.
1. Deploy this code. The database is ready for it, and the version running now keeps working with the new database.
2. Sign in, add a few test bookings (tick "This is a test booking") and walk each through section 3.
3. Send a test email from the dashboard and check that it arrives.
4. Remove the test data with the dashboard button.

**Waiting on the business** (the go-live checklist on the dashboard tracks these):

- The real phone number and street address in Settings. The live site still shows `+91 00000 00000` and "Update your street address in Admin → Settings".
- Registered business name, GSTIN, state code, and the GST rate and SAC code, checked by the accountant (System → Billing details).
- Bank account and UPI ID for invoices.
- Invoice, quotation and voucher wording based on the actual booking and cancellation policy.
- The vendor list with their rates, and the driver list.
- Staff names and emails for their logins.
- Real customer testimonials, if they want the reviews section back.

## 2. Roles

| | Owner | Accounts | Sales |
|---|---|---|---|
| Enquiries, quotations, bookings, tasks | Yes | Yes | Yes |
| Change booking status, assign vehicle and driver | Yes | Yes | Yes |
| Issue invoices, record payments and refunds | Yes | Yes | No (can open and send issued documents) |
| Vendors, vendor rates, vendor cost, vendor payments | Yes | Yes | No, never shown |
| Profit and reports | Yes | Yes | No, never shown |
| Website content, SEO pages, blog, fleet, tariff | Yes | No | No |
| Staff, billing details, settings | Yes | No | No |

The owner signs in with `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` from the hosting settings, as before. Everyone else gets a login under System → Staff: name, email, role and a starting password of at least 10 characters. They can change it under My account. Switching a login off takes effect on their next click; their history stays.

What a role may not see is removed on the server, not just hidden on screen. Sales staff never receive vendor costs, vendor payments or profit figures.

## 3. The workflow in the admin

| Step | Where | What to do |
|---|---|---|
| 1. Enquiry | Website form, or Enquiries → New | Website enquiries arrive here. Phone and walk-in enquiries are added with the same form. |
| 2. Follow-up | Enquiry screen | Set the stage, the next follow-up time and who handles it. Due follow-ups show on the dashboard and the Tasks page. |
| 3. Quotation | Enquiry → Make a quotation | Lines are prefilled from the enquiry. Save, then send by email or WhatsApp. |
| 4. Confirmation | Quotation → Make the booking, or Enquiry → Book now | Creates the booking at the quoted price, linked to the enquiry and quotation. |
| 5. Advance invoice | Booking → Documents → New proforma, then Create invoice → Advance | The proforma asks for the advance. Once it's paid and recorded, the booking appears under Accounts → Invoices → Ready to invoice; create the advance invoice for that payment and issue it. |
| 6. Booking voucher | Booking → Documents → Booking voucher | Available once confirmed. Shows trip, vehicle, driver and payments. |
| 7. Vendor | Booking → Details → Vendor, vehicle and driver | Vendors are listed by their price for this trip, lowest first (from the rates on each vendor's page). Pick one; the vendor cost fills in and can be changed. |
| 8. Vehicle and driver | Same panel, then Mark vehicle assigned | Pick our vehicle or one of the vendor's saved vehicles (or type a one-off number plate), and pick or type the driver. Send the trip on WhatsApp to the vendor and the driver, save, then mark assigned. A saved vehicle can't be put on two overlapping trips. |
| 9. Trip | Status → Start trip; Trip log | Record opening and closing kilometres and times. Add tolls, parking and extra km under Extra charges. |
| 10. Completion | Status → Mark completed | Can also email the customer. |
| 11. Final collection | Documents → Create invoice → Final balance (or Part payment); Payments → Record payment | The final invoice is the agreed price and billed charges, less the advance and part invoices already issued. Each payment gets a receipt number. |
| 12. Vendor settlement | Payments to the vendor (on the booking) | Shows what is still owed to the vendor, including charges marked "We owe the vendor". |
| 13. Profit | Money panel → Mark settled | Profit = revenue before GST − vendor cost − vendor charges − our own costs. Settling needs the customer and vendor balances at zero. |

Allowed status changes: waiting → confirmed, declined or cancelled; confirmed → vehicle assigned or cancelled; assigned → trip in progress, completed, back to confirmed (removes vehicle and driver) or cancelled; in progress → completed or cancelled. The database refuses anything else, and logs who made each change.

## 4. Documents

- **Types:** proforma (advance request, not a tax invoice), tax invoice (or "Invoice" when GST is off), credit note, debit note, receipt or refund voucher, booking voucher, quotation. All print on one A4 template in royal blue, gold and white, and empty fields are left out.
- **Numbers:** one series per type and financial year (April to March), for example `TTB/26-27/0001`, `PI/26-27/0001`, `CN/26-27/0001`, `RCPT/26-27/0001`. Numbers are taken only when a document is issued, so there are no gaps. Test bookings use a separate `TEST-` series. Prefixes are set in Billing details.
- **GST:** amounts on lines are before GST. The same state gives CGST + SGST; another state gives IGST. The place of supply is the customer's state when they give a GSTIN, otherwise the business's state. Totals round to the rupee with a round-off line, and the total is printed in words. Have the accountant confirm the rate (5% by default), the SAC (996601 by default) and these place-of-supply rules before relying on them.
- **Invoices per payment:** a booking can have an advance invoice, part-payment invoices and one final invoice. Advance and part invoices are for the payments you tick; the final invoice covers the rest of the agreed price and the billed charges. Each invoice prints only the payments it covers, and the booking's money summary keeps the full agreed price until the final invoice is issued.
- **Locking:** a draft can be edited or deleted. Once issued, the database refuses any change; corrections go through credit or debit notes against the invoice. A proforma can be cancelled with a reason. Issued invoices are never deleted.
- **Payments** are never edited or deleted either. A wrong entry is voided with a reason and entered again.
- **Sharing:** every document has PDF, Email, WhatsApp and Copy link buttons. The customer gets a private link (`/api/d/...`) that opens the PDF. Drafts are never shared, links are kept out of search engines, and the link route is rate-limited.
- **Vendor cost and profit never appear on any document.**
- **Samples:** `docs/samples/` has one invoice per service type (airport, local, outstation round trip, one way, fixed package, custom) plus a proforma, credit note, quotation, receipt and voucher, made with placeholder business details. Regenerate them with `npm run pdf:samples`.

## 5. Email

- What is sent: enquiry and booking alerts to the owner, booking confirmations and status updates to customers, and documents sent from the admin.
- Requirements in the hosting settings: `RESEND_API_KEY`, and `EMAIL_FROM` on a domain verified in Resend (with Resend's SPF and DKIM records added in Cloudflare DNS).
- Owner alerts go to `ADMIN_NOTIFY_EMAIL`. Before this update, an empty `ADMIN_NOTIFY_EMAIL` meant alerts were silently skipped; they now fall back to `ADMIN_EMAIL`.
- To check: Overview → Go-live checklist → **Send a test email**. It sends one email straight away and shows the provider's answer. The same panel shows the last failed email's error. Email logs are under System.
- Failed emails retry automatically (the daily cron on Vercel's free plan; see `DEPLOY.md` section 6) and can be resent from the booking screen or Email logs.

## 6. Backup and recovery

- **Supabase backups:** the Pro plan keeps daily backups (and point-in-time recovery as an add-on). The free plan keeps none, so take your own.
- **Your own backup** (needs the database connection string from Supabase → Project settings → Database, and the Supabase CLI):

  ```bash
  supabase db dump --db-url "$DATABASE_URL" -f backup-schema.sql
  ```

  ```bash
  supabase db dump --db-url "$DATABASE_URL" --data-only -f backup-data.sql
  ```

  Keep these files somewhere private. They contain customer details, so never commit them to Git.
- **Restore** into an empty project: run `backup-schema.sql`, then `backup-data.sql`, with `psql "$DATABASE_URL" -f <file>`. To rebuild a project from the code instead, apply `supabase/migrations/*.sql` in order, then `supabase/seed.sql`.
- **Spreadsheet exports** from the admin: Bookings → Export, every list's export button, and Reports → Profit by booking (CSV).
- **Code:** everything is in Git. Hosting settings (environment variables) are not in Git; keep a private copy.

## 7. Deploying the CRM

1. The migrations are already applied to the live project. For any other database, apply them in order: `20261125000004_crm_statuses.sql`, `20261125000005_crm.sql`, `20261125000006_advisor_fixes.sql`, `20261125000007_invoice_purposes.sql`, then `20261126000008_vendor_vehicles.sql` (Supabase SQL editor, or `supabase db push`). Run them as separate steps, because Postgres needs the new status values saved before the second file uses them.
2. No new environment variables are needed. Check the email ones in section 5.
3. Deploy as in `DEPLOY.md`. `next.config.ts` already ships the PDF fonts and logo with the routes that print PDFs.
4. Sign in as the owner and work through the go-live checklist on the dashboard.

## 8. Where things are in the code

| Path | What |
|---|---|
| `src/modules/auth/permissions.ts`, `guard.ts` | Roles, permission checks, staff sessions |
| `src/modules/crm/shared.ts` | Labels, workflow stages, trip helpers (safe for the browser) |
| `src/modules/crm/actions/*` | Every CRM save and action (server only, each checks the role) |
| `src/modules/crm/server/*` | Data loading, billing details, documents, rate comparison, lists, reports |
| `src/modules/crm/documents/model.ts` | GST totals, numbering, the rows printed per service type |
| `src/modules/crm/pdf/*` | The master A4 template and PDF rendering |
| `src/components/admin/crm/*` | CRM screens |
| `src/app/admin/(panel)/…` | Pages: bookings, enquiries, quotations, invoices, payments, vendor-payments, vendors, tasks, reports, billing, staff |
| `src/app/api/admin/documents/…`, `src/app/api/d/[token]` | PDF downloads for staff and customers |
| `supabase/migrations/20261125000004/5_*.sql` | Tables, locks, numbering, status rules, money view, test-data purge |
| `supabase/migrations/20261125000006_advisor_fixes.sql` | Removes the unused Supabase Auth admin policies, pins a function's search path, indexes older foreign keys |
| `supabase/migrations/20261125000007_invoice_purposes.sql` | Links each payment to the invoice that covers it; the money summary for advance, part and final invoices |
| `supabase/migrations/20261126000008_vendor_vehicles.sql` | Vehicles can belong to a vendor (empty means our own) |
| `src/modules/crm/server/invoicing.ts` | What is waiting to be invoiced, and what each kind of invoice would cover |

## 9. Tests

- `npm test`: 59 tests, including GST totals, financial-year numbering, amounts in words, trip rows per service type and workflow stages. Writing these found and fixed a bug where documents dated 1 April were numbered in the previous financial year.
- `npm run test:sql`: applies every migration and the seed data to a throwaway local Postgres, then walks a booking through the workflow: status rules, numbering, locked invoices and payments, the money and profit figures, test-data purge, and that none of the CRM tables can be read with the public keys. `tests/sql/invoice_purposes.sql` checks advance, part and final invoices and the payment links; `tests/sql/vendor_vehicles.sql` checks that a vendor's vehicle can't be double-booked. Needs Postgres installed locally.
- `npm run pdf:samples`: renders the sample PDFs into `docs/samples/`.
- `npm run build` and `npm run lint` pass.
- `tests/sql/crm_live_smoke.sql`: the same workflow checks for the live database, inside a transaction that is rolled back. Passed on 25 Nov 2026.
- Still to do: the walkthrough in the admin screens with test bookings (section 1).
