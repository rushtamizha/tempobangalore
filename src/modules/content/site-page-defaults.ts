import { andList } from "@/lib/utils";
import { BOOKING_RULES } from "@/modules/bookings/schemas";
import type { PageBlock, PageIcon } from "./page-blocks";
import type { PageContent, PageFact, PageFaq, SitePageSlug } from "./site-pages";

/*
 * The key facts, content and questions About Us and the four policies came with, written from today's settings, fleet
 * and prices. A page shows these until its facts, content or questions are changed in Admin → Content → Company &
 * policy pages, and "Restore original text" brings them back. {phone}, {email} and the other values in curly brackets
 * fill in from Settings wherever the page is shown (see fillTokens in page-blocks.ts).
 */

export interface DefaultsContext {
  /** The rating shown with the reviews, from Settings. */
  rating: { value: number; count: number } | null;
  /** The fewest and the most passenger seats across the fleet. */
  seats: [number, number] | null;
  categoryCount: number;
  /** The free period and the charge read from the cancellation terms in Settings. */
  rule: { hours: number; charge: string } | null;
  /** States whose permit is added to the fare. */
  permits: string[];
  /** Some vehicle has today's rates, so the rate table has rows. */
  hasRates: boolean;
  /** Cloudflare's spam check is on for the forms. */
  spamCheck: boolean;
}

const h = (text: string): PageBlock => ({ type: "heading", level: 2, text });
const p = (text: string): PageBlock => ({ type: "paragraph", text });
const live = (part: Extract<PageBlock, { type: "live" }>["part"], eyebrow = "", title = "", text = ""): PageBlock => ({ type: "live", part, eyebrow, title, text });
const steps = (items: [string, string][]): PageBlock => ({ type: "steps", items: items.map(([title, text]) => ({ title, text })) });
const table = (columns: [string, string], rows: [string, string][]): PageBlock => ({ type: "table", caption: "", columns, rows });
const fact = (icon: PageIcon, value: string, label: string): PageFact => ({ icon, value, label });
const faq = (question: string, answer: string): PageFaq => ({ question, answer });

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const { minLeadHours, maxAdvanceDays, maxTripDays } = BOOKING_RULES;
const ahead = maxAdvanceDays === 365 ? "1 year" : `${maxAdvanceDays} days`;

function about(c: DefaultsContext): PageContent {
  return {
    facts: [
      ...(c.rating ? [fact("star", `${c.rating.value.toFixed(1)} out of 5`, `From ${c.rating.count.toLocaleString("en-IN")} Google reviews`)] : []),
      ...(c.seats ? [fact("users", `${c.seats[0]} to ${c.seats[1]} seats`, `Across ${c.categoryCount} vehicle types`)] : []),
      fact("message", "{hours}", "Phone and WhatsApp"),
    ],
    blocks: [
      live("fleet", "Fleet", "What we rent", "Every vehicle comes with a driver. Choose by the number of people travelling."),
      live("destinations", "Outstation", "By road from Bengaluru", "Road distance one way to nine places. Pick one to fill in the booking form."),
      {
        type: "points", eyebrow: "Booking with us", title: "What you can expect", text: "",
        items: [
          { icon: "route", title: "You see how the fare is made", text: "The booking form shows the road on a map, the rate per km and what is paid on top." },
          { icon: "message", title: "You ask first and pay later", text: "A booking request is free to send. We ask for an advance once the vehicle is confirmed." },
          { icon: "id-card", title: "You know who is driving", text: "Before the trip we send the vehicle number and the driver's name and mobile." },
          ...(c.rule ? [{ icon: "calendar-check" as const, title: "You can cancel", text: `Cancellation is free up to ${c.rule.hours} hours before pickup.` }] : []),
        ],
      },
      live("reviews"),
      live("how-it-works"),
      live("visit-us", "Office", "Where to find us", "Call before you come, so the right person is there to help you."),
    ],
    faqs: [],
  };
}

function pricing(c: DefaultsContext): PageContent {
  return {
    facts: [
      fact("route", "Per km", "Outstation trips, by road distance"),
      fact("clock", "Hours and km", "Local hire, as a package"),
      fact("wallet", "No payment", "Needed to send a booking request"),
    ],
    blocks: [
      h("Outstation trips"),
      p("We measure the road from your pickup point to your destination. The vehicle then has to come back to Bengaluru, so your fare covers the road there and back at the vehicle's rate per km. It is the same when you only need a drop."),
      live("fare-sum"),
      p("Sightseeing, detours and extra stops add km. Each extra km is charged at the rate shown with your fare."),
      h("An example on the map"),
      live("fare-example"),
      h("What the fare covers"),
      live("fare-covers"),
      h("Local hire"),
      p("Trips inside the city are booked as a package with a set number of hours and km. Waiting time counts toward the hours. If you go past either limit, extra hours and extra km are added at the rates shown with the package."),
      live("local-packages"),
      h("Airport transfers"),
      live("airport-ranges"),
      h("When you pay"),
      steps([
        ["Send your request", "You pay nothing to ask for a vehicle."],
        ["Pay the advance", "Once the vehicle is confirmed, we ask for an advance and send an invoice for it."],
        ["Travel", "Before you leave, we send the vehicle number and the driver's name and mobile."],
        ["Pay the balance", "The final invoice has the agreed price and any extras, less your advance."],
      ]),
      p("You can pay by UPI. Ask us if you need another way to pay."),
      h("When a fare can change"),
      p("The fare on the website is an estimate until we confirm your booking. We check the distance again with your exact pickup point. If you change the date, the vehicle or the route, we work out the fare again."),
      ...(c.hasRates ? [h("Current rates"), p("These are the rates in use today. Each vehicle's page has the full list. [See the fleet](/fleet)"), live("rates")] : []),
    ],
    faqs: [
      faq("I only need a drop. Why does the fare cover the way back?", "The driver has to bring the vehicle back to Bengaluru after dropping you, so the fare covers the road both ways."),
      faq("Is driver bata part of the fare?", "No. It is a set amount for each day of the trip, and you pay it on top of the fare."),
      faq("Why does my trip show “Custom quote”?", "We show a fare when the vehicle has a rate and we can measure the road. For any other trip, send the request and our team replies with the price."),
      faq("Can the invoice be in our company's name?", "Yes. Share the company name and GSTIN with us, and we issue the invoice in that name."),
    ],
  };
}

function cancellation(c: DefaultsContext): PageContent {
  const rule = c.rule;
  const days = rule && rule.hours % 24 === 0 && rule.hours < 168 ? rule.hours / 24 : 0;
  return {
    facts: rule ? [
      fact("calendar-check", "Free", `Up to ${rule.hours} hours before pickup`),
      fact("calendar-x", `Up to ${rule.charge}`, `Within ${rule.hours} hours of pickup`),
      fact("chat", "Call, WhatsApp or email", "With your booking reference"),
    ] : [],
    blocks: [
      h("What it costs to cancel"),
      live("cancel-timeline"),
      p("{cancellation terms}"),
      h("How to cancel"),
      steps([
        ["Find your booking reference", "It is in the email we sent when you booked, and on your booking page."],
        ["Tell us", "Call {phone}, [send a WhatsApp message]({whatsapp}) or email {email}."],
        ["We close the booking", "Our team confirms the cancellation and the charge, if there is one."],
      ]),
      h("If you have paid an advance"),
      p("When you cancel in the free period there is no charge, so we return the advance you paid. When a charge applies, we take it from the advance and return the rest. Ask us for the refund date when you cancel."),
      h("Changing your trip instead"),
      p("You can ask for another date, a different vehicle or a new route without cancelling. Tell us as early as you can. We check that the vehicle is free and work out the fare again."),
      h("If we can't take your request"),
      p("We check the vehicle before we confirm a booking, and we ask for an advance only after that. If nothing is free for your dates, we tell you and you can ask about another vehicle or date."),
    ],
    faqs: [
      ...(rule ? [
        faq("When does free cancellation end?", `${rule.hours} hours before the pickup time in your booking.${days ? ` For a pickup on Saturday at 6 AM, that is ${DAYS[(6 - days + 7) % 7]} at 6 AM.` : ""}`),
        faq("How much will I pay if I cancel later than that?", `Up to ${rule.charge}, which depends on the vehicle you booked. Call us with your booking reference and we tell you the amount before you cancel.`),
      ] : []),
      faq("Does it cost anything to withdraw a request you haven't confirmed?", "No. A booking request is free to send and free to withdraw."),
      faq("Can I move my booking to another date?", "Yes, if the vehicle is free on the new date. Call us with your booking reference. We check the vehicle and work out the fare again."),
    ],
  };
}

function terms(c: DefaultsContext): PageContent {
  const extras = c.permits.length
    ? `Driver bata, toll and parking are paid on top. The ${andList(c.permits)} permit is added to the fare, and any other state permit is paid on top.`
    : "Driver bata, toll, parking and state permits are paid on top.";
  return {
    facts: [
      fact("clock", `${minLeadHours} hours`, "Shortest notice for an online request"),
      fact("calendar-range", ahead, "How far ahead you can book"),
      fact("route", `${maxTripDays} days`, "Longest trip you can book online"),
    ],
    blocks: [
      h("Sending a request"),
      p(`The booking form sends us a request with your trip and the vehicle you chose. It is free to send. An online request needs at least ${minLeadHours} hours' notice and can be for a date up to ${ahead} away. For anything sooner, call us.`),
      h("When a booking is confirmed"),
      p("Your booking is confirmed once our team has checked the vehicle and told you so by phone or email. Until then it is a request, and we may have to decline it if no vehicle is free."),
      h("Your trip details"),
      p("Please give us the correct pickup point, destination, dates and number of passengers. We choose the vehicle and work out the fare from them, so a change to any of them can change the fare."),
      h("Vehicle, seats and driver"),
      p("Each vehicle is listed with its passenger seats. The driver has a separate seat. Book a vehicle with a seat for every person travelling. Every vehicle comes with a driver, and we send you the vehicle number and the driver's name and mobile before the trip."),
      h("Fares and extras"),
      p(`Outstation fares go by the road distance to your destination and back. ${extras} The [Pricing Policy](/pricing-policy) explains each of them.`),
      h("Route, extra km and extra hours"),
      p("An outstation fare covers the direct road. Local packages cover a set number of hours and km. Anything beyond that is charged at the rates shown with your fare."),
      h("Payment"),
      p("We ask for an advance once the vehicle is confirmed and send an invoice for it. The final invoice has the agreed price and any extras from the trip, less your advance."),
      h("Cancelling a booking"),
      p("{cancellation terms} The [Cancellation Policy](/cancellation-policy) has the steps."),
      h("Your personal details"),
      p("We use the details you give us to run your booking. The [Privacy Policy](/privacy-policy) lists what we collect and who sees it."),
      h("Changes to these terms"),
      p("When we change this page, we change the date at the top. Questions about these terms can go to {email}."),
    ],
    faqs: [
      faq("Do I have to pay to send a request?", "No. We confirm the vehicle first, then ask for the advance."),
      faq("How will I know my booking is confirmed?", "Our team checks the vehicle for your dates and tells you by phone or email. Your booking page shows the status too."),
      faq("Can I add stops during the trip?", "Yes. Add them when you book or tell the driver on the day. Extra km are charged at the rate shown with your fare."),
      faq("Can I rent a vehicle without a driver?", "No. Every vehicle comes with a driver."),
    ],
  };
}

function privacy(c: DefaultsContext): PageContent {
  return {
    facts: [
      fact("hand-coins", "Never sold", "We do not sell your details"),
      fact("cookie", "One cookie", "It remembers your enquiry for 7 days"),
      fact("eye-off", "No ad tracking", "No advertising or analytics cookies"),
    ],
    blocks: [
      h("What we collect and why"),
      p("We collect only what you type into our forms or tell us on a call, and what we need to keep the forms safe."),
      table(["What we collect", "Why we need it"], [
        ["Name, mobile number and email (optional)", "To reply to you, confirm the booking and send your quotation, invoices and receipts."],
        ["Pickup, destination, dates and group size", "To work out the fare and plan the vehicle and driver."],
        ["Passenger names and ages", "Optional. We keep them with your booking."],
        ["Company name, GSTIN and billing address", "Only when you ask for an invoice in your company's name."],
        ["IP address and browser type", "To stop spam and repeated requests on our forms."],
        ["Call and WhatsApp presses", "The page, the website or ad that sent you, your town from your internet connection, and phone or computer. It shows us which pages and ads bring calls. Each visitor counts once, and we don't keep the IP address."],
      ]),
      h("Who sees your details"),
      p("We do not sell your details. These are the people and services that use them for your trip:"),
      table(["Who", "What they see"], [
        ["Our team", "Everything in your enquiry and booking."],
        ["The driver and the vehicle's owner on your trip", "Your name, mobile number, pickup point and trip times."],
        ["The companies that run our website, database and email", "They store and deliver the details for us."],
        ["Google Maps", "The places you enter, to suggest addresses and measure the road. It does not get your name or number from us."],
        ...(c.spamCheck ? [["Cloudflare", "Your IP address and browser, to check that a person is filling in the form."] as [string, string]] : []),
      ]),
      h("Cookies"),
      p("One cookie remembers your enquiry for 7 days, so you can come back and finish the booking. Your browser also keeps the trip you typed until you close the tab, and the website or ad that sent you here for 30 days, so a later Call or WhatsApp press is counted under it. There are no advertising or analytics cookies on this website."),
      h("How long we keep your details"),
      p("We keep enquiries so we can find your trip when you call again, and we delete yours when you ask. Bookings, invoices and payment records stay in our accounts."),
      h("See, correct or delete your details"),
      p("Email {email} or call {phone} and tell us what you want to see, correct or delete. Give us the mobile number you booked with, so we can find your details."),
      h("Changes to this policy"),
      p("When we change what we collect or who sees it, we change this page and the date at the top."),
    ],
    faqs: [
      faq("Does this website ask for my card or UPI PIN?", "No. There is no payment form on this website. We send you a UPI QR code for the advance once the vehicle is confirmed. Never share your UPI PIN or an OTP with anyone."),
      faq("Do I have to enter every passenger's name?", "No. Passenger names and ages are optional."),
      faq("Can you delete my details?", "Yes. Call or email us with the mobile number you booked with and we delete your enquiry and contact details. Invoices and payment records stay in our accounts."),
    ],
  };
}

const BUILDERS: Record<SitePageSlug, (c: DefaultsContext) => PageContent> = {
  about, "pricing-policy": pricing, "cancellation-policy": cancellation, terms, "privacy-policy": privacy,
};

/** A built-in page's own key facts, content and questions, written from today's settings, fleet and prices. */
export function defaultContent(slug: SitePageSlug, c: DefaultsContext): PageContent {
  return BUILDERS[slug](c);
}
