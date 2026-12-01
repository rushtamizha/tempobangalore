# TTBooking.in booking CRM: completion plan

Everything below lives in the admin panel (`/admin`). The public website keeps its current job: SEO pages, blog, booking requests and booking confirmations. No CRM screen, cost or document is visible to visitors. The one exception is a private, unguessable link that lets a customer download their own invoice, receipt or voucher, which only works when staff share it.

## 1. Workflow

| # | Stage | Where it happens | Booking status after |
|---|---|---|---|
| 1 | Enquiry | Website form, phone, WhatsApp or walk-in (staff can add one) | enquiry: New |
| 2 | Customer follow-up | Follow-up tasks on the enquiry, with due dates and an owner | enquiry: Contacted |
| 3 | Quotation | Quotation built from the enquiry, PDF sent by email or WhatsApp | enquiry: Quoted |
| 4 | Customer confirmation | Quotation accepted, booking created from it | booking: Confirmed |
| 5 | Advance payment invoice | Proforma invoice for the advance, then the advance is recorded with a receipt | booking: Confirmed |
| 6 | Booking confirmation voucher | Voucher PDF with trip, vehicle and driver details | booking: Confirmed |
| 7 | Vendor assignment | Vendor chosen with the rate comparison, agreed vendor cost saved | booking: Assigned |
| 8 | Vehicle and driver assignment | Own vehicle or vendor vehicle number, driver name and phone | booking: Assigned |
| 9 | Trip execution | Trip started with start km and time | booking: On trip |
| 10 | Trip completion | End km and time, extra km and hours, tolls, parking, permits | booking: Completed |
| 11 | Final collection | Final tax invoice, balance recorded with a receipt | booking: Completed, paid |
| 12 | Vendor settlement | Vendor payments (part or full) against the booking | booking: Settled |
| 13 | Profit | Revenue (excluding GST) minus vendor cost and company costs | shown on the booking and in reports |

Website booking requests join the same flow at stage 4 (status Pending confirmation until staff confirm).

Cancellation can happen at any stage before completion: staff enter the reason and the cancellation charge, refunds are recorded as payments out, and an issued invoice is reversed with a credit note.

## 2. Roles

The owner login from the environment (`ADMIN_EMAIL`) always works and has full access. The owner adds staff under **System → Staff** with a name, email, role and password.

| Area | Owner | Accounts | Sales |
|---|---|---|---|
| Enquiries, follow-ups, tasks | Yes | Yes | Yes |
| Quotations and customer prices | Yes | Yes | Yes |
| Bookings, vehicle and driver details | Yes | Yes | Yes |
| Booking vouchers | Yes | Yes | Yes |
| Invoices, receipts, credit and debit notes | Yes | Yes | View and share only |
| Record customer payments and refunds | Yes | Yes | No |
| Vendors, vendor rates, rate comparison | Yes | Yes | No |
| Vendor cost, vendor payments, settlements | Yes | Yes | No |
| Profit and financial reports | Yes | Yes | No |
| Website content, SEO, blog, fares, fleet | Yes | No | No |
| Settings, staff, audit log | Yes | No | No |

Sales never receive vendor costs, vendor rates or profit from the server, so they can't appear in their screens, exports or PDFs.

## 3. Documents

One master A4 design (royal blue, gold and white) is used for every document; only the title and the relevant sections change.

| Document | Number series (per financial year, April to March) | When |
|---|---|---|
| Quotation | `QT/26-27/0001` | Before confirmation |
| Proforma invoice (advance request) | `PI/26-27/0001` | After confirmation |
| Receipt | `RCPT/26-27/0001` | Each customer payment |
| Booking voucher | Booking reference | After confirmation |
| Tax invoice | `TTB/26-27/0001` (prefix set in Billing settings) | After the trip, or at confirmation for fixed prices |
| Credit note | `CN/26-27/0001` | Cancellation, refund or price reduction after an invoice |
| Debit note | `DN/26-27/0001` | Extra charges after an invoice |

* Numbers are assigned only when a document is issued, never reused, and stay under GST's 16-character limit.
* An issued invoice can't be edited or deleted (enforced in the database). Corrections go through a credit or debit note.
* Trip details change by service type: Airport, Local, Outstation round trip, Outstation one way, Fixed package, Custom.
* Fare lines with a zero value and empty fields are left out.
* Customer documents never include vendor cost, vendor payout or profit.
* Each document can be downloaded, printed, emailed as a PDF attachment or shared on WhatsApp with its private link.

## 4. GST

Billing settings hold the legal name, GSTIN, PAN, state and state code, SAC (default 996601), GST rate (default 5%), bank and UPI details, signatory and terms. Intra-state invoices split GST into CGST and SGST; inter-state invoices use IGST. Place of supply defaults to the customer's billing state when they give a GSTIN, otherwise the supplier's state, and can be changed on the invoice. A reverse-charge flag is available per invoice. If the business isn't GST-registered, documents show no GST and are titled "Invoice".

**Before live invoicing, the business's accountant must confirm the GST rate, SAC and place-of-supply rule in Billing settings.**

## 5. Database (new)

| Table | Holds |
|---|---|
| `staff_users` | Staff logins: name, email, role, scrypt password hash, active |
| `vendors` | Vendor contact, GSTIN, PAN, bank and UPI details |
| `vendor_rates` | Per vendor, vehicle and trip type: per km, daily minimum, allowances, local packages, airport price |
| `drivers` | Own and vendor drivers |
| `quotations` | Quote lines, tax, validity and status |
| `documents` | Proforma invoices, tax invoices, credit and debit notes: a frozen snapshot of everything printed |
| `document_counters` | Number series per financial year |
| `payments` | Customer payments in (advance, balance) and refunds out, with receipt numbers |
| `vendor_payments` | Payments to vendors, per booking or on account |
| `booking_charges` | Extra km and hours, tolls, parking, permits and other charges after the trip |
| `tasks` | Follow-ups and to-dos with due date, owner and link to an enquiry or booking |

New booking fields: service type, source, passengers, billing details, trip extras (flight, package, inclusions), agreed customer price, vendor and vendor cost, vehicle number, driver, trip start and end km and time, cancellation reason and charge, settled date, and a test flag.

A `booking_finance` view adds up each booking: invoiced, received, refunded, balance due, vendor payable, vendor paid, vendor balance and profit.

All new tables are admin-only: row-level security is on with no public access.

## 6. Test data

Bookings marked **Test** use separate `TEST-` number series, so testing never uses up real invoice numbers. The owner can delete all test data in one step before go-live.

## 7. What the business must provide

* Legal name, registered address, GSTIN, PAN, state code, bank and UPI details, signatory name.
* Accountant's confirmation of GST rate, SAC and place of supply.
* Real phone number and address for the website, real testimonials (or removal), real rates for every vehicle.
* Access to the domain's DNS so the email sender can be verified.
* A list of vendors and their rates (they can also be entered in the admin).

## 8. Handover checklist

* Finished and pending modules list (`docs/HANDOVER.md`).
* A walkthrough of each workflow with sample bookings.
* Backup and restore steps (`docs/HANDOVER.md`).
* Staff and permission setup steps.
* Deployment guide (`DEPLOY.md`).
