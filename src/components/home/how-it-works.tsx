import { CalendarCheck, Car, ClipboardList, MapPinned } from "lucide-react";
import { SectionHeading } from "@/components/ui/misc";

const STEPS = [
  { icon: MapPinned, title: "Plan your trip", body: "Pick trip type, pickup, destination and dates." },
  { icon: Car, title: "Choose your vehicle", body: "Compare Tempo Travellers and Urbanias with a clear fare breakdown." },
  { icon: ClipboardList, title: "Send your request", body: "Add passengers and notes. No payment needed to request." },
  { icon: CalendarCheck, title: "Get confirmation", body: "Our team checks availability and confirms your booking by email." },
];

export function HowItWorks() {
  return (
    <section className="section container-x" aria-labelledby="how-h">
      <SectionHeading eyebrow="How it works" title={<span id="how-h">Booked in four simple steps</span>} align="center" />
      <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="absolute top-8 right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-transparent via-brand-200 to-transparent lg:block" aria-hidden />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative text-center">
            <div className="relative mx-auto grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[var(--shadow-lift)]">
              <s.icon className="size-7" aria-hidden />
              <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-amber-400 text-xs font-bold text-ink">{i + 1}</span>
            </div>
            <h3 className="mt-5 text-lg font-bold">{s.title}</h3>
            <p className="mx-auto mt-2 max-w-60 text-sm text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
