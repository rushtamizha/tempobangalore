"use client";

import * as P from "@radix-ui/react-popover";
import { MapPin } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { Place } from "@/modules/bookings/schemas";
import { cn } from "@/lib/utils";

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

type Suggestion = { label: string; main: string; secondary?: string; placeId?: string };

// Used only until a Google Maps key is added: a few common places, so the form still works.
const LOCAL_SUGGESTIONS = [
  "Kempegowda International Airport, Bengaluru", "Majestic (Kempegowda Bus Station), Bengaluru", "MG Road, Bengaluru",
  "Koramangala, Bengaluru", "Indiranagar, Bengaluru", "Whitefield, Bengaluru", "Electronic City, Bengaluru",
  "HSR Layout, Bengaluru", "Jayanagar, Bengaluru", "JP Nagar, Bengaluru", "Marathahalli, Bengaluru", "Hebbal, Bengaluru",
  "Yelahanka, Bengaluru", "Banashankari, Bengaluru", "Rajajinagar, Bengaluru", "Malleshwaram, Bengaluru",
  "Bellandur, Bengaluru", "Sarjapur Road, Bengaluru", "Bannerghatta Road, Bengaluru", "Yeshwanthpur, Bengaluru",
  "Mysuru, Karnataka", "Coorg (Madikeri), Karnataka", "Chikmagalur, Karnataka", "Ooty, Tamil Nadu", "Chennai, Tamil Nadu",
  "Pondicherry", "Hampi, Karnataka", "Gokarna, Karnataka", "Wayanad, Kerala", "Tirupati, Andhra Pradesh",
  "Sakleshpur, Karnataka", "Kodaikanal, Tamil Nadu", "Munnar, Kerala", "Goa", "Hyderabad, Telangana",
  "Nandi Hills, Karnataka", "Dharmasthala, Karnataka", "Udupi, Karnataka", "Mangaluru, Karnataka",
].map((label): Suggestion => {
  const [main, ...rest] = label.split(",");
  return { label, main: main!.trim(), secondary: rest.join(",").trim() || undefined };
});

type Prediction = { placeId?: string; text?: { text: string }; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } };

/**
 * Google Places autocomplete for any address, landmark or town in India, ranked near Bangalore first. The same rules
 * apply to pickup and drop. The place id goes with the choice, so the server measures the road distance exactly.
 */
async function placesAutocomplete(input: string, signal: AbortSignal): Promise<Suggestion[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": MAPS_KEY! },
    body: JSON.stringify({ input, includedRegionCodes: ["in"], locationBias: { circle: { center: { latitude: 12.9716, longitude: 77.5946 }, radius: 50000 } } }),
  });
  const json = (await res.json()) as { suggestions?: { placePrediction?: Prediction }[] };
  return (json.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is Prediction => Boolean(p?.text?.text))
    .slice(0, 6)
    .map((p) => ({
      label: p.text!.text,
      main: p.structuredFormat?.mainText?.text ?? p.text!.text,
      secondary: p.structuredFormat?.secondaryText?.text,
      placeId: p.placeId,
    }));
}

export function LocationInput({ value, onChange, placeholder, inputProps, onBlur, tone = "pickup" }: {
  value: Place | undefined;
  onChange: (p: Place) => void;
  onBlur?: () => void;
  placeholder: string;
  /** Icon colour: green pin for where the trip starts, red pin for where it ends. */
  tone?: "pickup" | "drop";
  inputProps: Record<string, unknown> & { id: string };
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const text = value?.label ?? "";
  const abort = useRef<AbortController | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const showList = open && items.length > 0;

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2) return setItems([]);
    if (!MAPS_KEY) {
      const lq = q.toLowerCase();
      setItems(LOCAL_SUGGESTIONS.filter((s) => s.label.toLowerCase().includes(lq)).slice(0, 6));
      return;
    }
    const t = setTimeout(() => {
      abort.current?.abort();
      abort.current = new AbortController();
      placesAutocomplete(q, abort.current.signal).then(setItems).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [text, open]);

  const choose = (s: Suggestion) => {
    onChange({ label: s.label, ...(s.placeId ? { placeId: s.placeId } : {}) });
    setOpen(false);
    setActive(-1);
  };

  // The list renders in a portal anchored to the field, so no card/header with overflow:hidden can clip it,
  // and it flips above the field when there is no room below. Focus always stays in the input.
  return (
    <P.Root open={showList} onOpenChange={(o) => { if (!o) setOpen(false); }}>
      <P.Anchor asChild>
        <div ref={anchor} className="relative">
          <MapPin className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${tone === "drop" ? "text-[color:var(--pin-drop)]" : "text-[color:var(--pin-pickup)]"}`} aria-hidden />
          <Input
            {...inputProps}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            placeholder={placeholder}
            value={text}
            className="pl-10"
            onChange={(e) => {
              // Typing replaces any earlier choice, including its place id.
              onChange({ label: e.target.value });
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              setTimeout(() => setOpen(false), 120);
              onBlur?.();
            }}
            onKeyDown={(e) => {
              if (!items.length) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
              else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(items[active]!); }
              else if (e.key === "Escape") setOpen(false);
            }}
          />
        </div>
      </P.Anchor>
      <P.Portal>
        <P.Content
          id={listId}
          role="listbox"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => { if (anchor.current?.contains(e.target as Node)) e.preventDefault(); }}
          data-lenis-prevent
          className="popover-anim z-[60] w-max min-w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-white py-1 text-ink [box-shadow:var(--pop-shadow)]"
        >
          {items.map((s, i) => (
            <div
              key={`${s.label}-${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }}
              className={cn("flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5", i === active ? "bg-brand-50" : "hover:bg-surface")}
            >
              <MapPin className={cn("mt-0.5 size-4 shrink-0", tone === "drop" ? "text-[color:var(--pin-drop)]" : "text-[color:var(--pin-pickup)]")} aria-hidden />
              <span className="min-w-0">
                <span className={cn("block truncate text-sm font-medium", i === active ? "text-brand-800" : "text-ink")}>{s.main}</span>
                {s.secondary && <span className="block truncate text-xs text-muted">{s.secondary}</span>}
              </span>
            </div>
          ))}
          {/* Google requires its attribution wherever Places results are shown without a Google map. */}
          {MAPS_KEY && <p className="border-t border-line/70 px-3.5 pt-1.5 pb-1 text-right text-[11px] text-muted">Powered by Google</p>}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
