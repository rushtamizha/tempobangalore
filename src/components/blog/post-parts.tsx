import Link from "next/link";
import { Facebook, Mail, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BOOKING_TEXT, bookingHref, bookingTitle, type BlockOf } from "@/modules/cms/blog-blocks";
import type { Faq } from "@/modules/content/types";
import { InlineText } from "./inline-text";

export interface TocItem { id: string; text: string; level: 2 | 3 }

export const FAQ_ID = "post-faqs";
export const FAQ_TITLE = "Frequently asked questions";

/** "On this page": links to the post's headings and places. */
export function TableOfContents({ items }: { items: TocItem[] }) {
  return (
    <nav aria-label="On this page" className="rounded-2xl border border-line bg-white p-5 text-sm">
      <p className="font-semibold text-ink">On this page</p>
      <ol className="mt-3 border-l border-line">
        {items.map((t) => (
          <li key={t.id}>
            <a href={`#${t.id}`} className={cn("-ml-px block border-l border-transparent py-1.5 text-muted transition-colors hover:border-brand-500 hover:text-ink", t.level === 3 ? "pl-6" : "pl-3")}>
              {t.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The post's own questions, as an accordion. Answers keep their links, bold and italic. */
export function PostFaqs({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return (
    <section aria-labelledby={`${FAQ_ID}-h`} id={FAQ_ID} className="mt-12 scroll-mt-24">
      <h2 id={`${FAQ_ID}-h`} className="text-2xl font-semibold text-ink">{FAQ_TITLE}</h2>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {faqs.map((f) => (
          <li key={f.id}>
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                {f.question}
                <span className="grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-line transition-transform duration-200 group-open:rotate-45">
                  <Plus className="size-4" aria-hidden />
                </span>
              </summary>
              <p className="pb-5 leading-relaxed text-ink/80 [&_a]:font-medium [&_a]:text-brand-600 [&_a]:underline [&_a]:underline-offset-4">
                <InlineText text={f.answer} />
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The booking box beside the post. Follows the post's first booking block, so a Coorg guide offers Coorg. */
export function TripCard({ trip }: { trip?: BlockOf<"booking"> }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <p className="font-semibold text-ink">{trip ? bookingTitle(trip) : "Book a Tempo Traveller or Urbania"}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{trip?.text || BOOKING_TEXT}</p>
      <Button asChild size="sm" className="mt-4 w-full">
        <Link href={trip ? bookingHref(trip.to, trip.trip) : "/book"}>Check fares</Link>
      </Button>
    </div>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.42.25-.69.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.48-8.41" />
    </svg>
  );
}

/** Share buttons. Plain links, so they work without JavaScript and send nothing until someone taps one. */
export function ShareLinks({ title, url }: { title: string; url: string }) {
  const links = [
    { label: "Share on WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: <WhatsAppIcon className="size-4" /> },
    { label: "Share on Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, icon: <Facebook className="size-4" aria-hidden /> },
    { label: "Share by email", href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`, icon: <Mail className="size-4" aria-hidden /> },
  ];
  return (
    <div className="flex items-center gap-2">
      <span className="mr-1 text-sm text-muted">Share</span>
      {links.map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label}
          className="grid size-10 place-items-center rounded-full text-ink/70 ring-1 ring-line transition-colors hover:bg-surface hover:text-ink">
          {l.icon}
        </a>
      ))}
    </div>
  );
}
