"use client";

import * as P from "@radix-ui/react-popover";
import { Crosshair, MapPin } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { Place } from "@/modules/bookings/schemas";
import { cn } from "@/lib/utils";

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

// Offline suggestions used when Google Places isn't configured.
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
];

async function placesAutocomplete(input: string, signal: AbortSignal): Promise<string[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": MAPS_KEY! },
    body: JSON.stringify({ input, includedRegionCodes: ["in"], locationBias: { circle: { center: { latitude: 12.9716, longitude: 77.5946 }, radius: 50000 } } }),
  });
  const json = (await res.json()) as { suggestions?: { placePrediction?: { text?: { text: string } } }[] };
  return (json.suggestions ?? []).map((s) => s.placePrediction?.text?.text).filter((s): s is string => Boolean(s)).slice(0, 6);
}

async function reverseGeocode(lat: number, lng: number) {
  if (!MAPS_KEY) return null;
  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${MAPS_KEY}`);
    const json = (await res.json()) as { results?: { formatted_address: string }[] };
    return json.results?.[0]?.formatted_address ?? null;
  } catch {
    return null;
  }
}

export function LocationInput({
  value, onChange, placeholder, allowCurrent, inputProps, onBlur, tone = "pickup", onLocateError,
}: {
  value: Place | undefined;
  onChange: (p: Place) => void;
  onBlur?: () => void;
  placeholder: string;
  allowCurrent?: boolean;
  /** Icon colour: green pin for where the trip starts, red pin for where it ends. */
  tone?: "pickup" | "drop";
  inputProps: Record<string, unknown> & { id: string };
  /** "Use my location" failed (message) or the problem was resolved (null). Shown in the field's message slot. */
  onLocateError?: (message: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const [locating, setLocating] = useState(false);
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
      setItems(LOCAL_SUGGESTIONS.filter((s) => s.toLowerCase().includes(lq)).slice(0, 6));
      return;
    }
    const t = setTimeout(() => {
      abort.current?.abort();
      abort.current = new AbortController();
      placesAutocomplete(q, abort.current.signal).then(setItems).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [text, open]);

  const choose = (label: string) => {
    onChange({ label });
    onLocateError?.(null);
    setOpen(false);
    setActive(-1);
  };

  const useCurrent = () => {
    if (!("geolocation" in navigator)) return onLocateError?.("Location isn't available here. Please type your area.");
    setLocating(true);
    onLocateError?.(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const lat = Number(coords.latitude.toFixed(6));
        const lng = Number(coords.longitude.toFixed(6));
        const label = (await reverseGeocode(lat, lng)) ?? `Current location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        onChange({ label, lat, lng });
        setLocating(false);
        onLocateError?.(null);
      },
      (err) => {
        setLocating(false);
        onLocateError?.(err.code === err.PERMISSION_DENIED ? "Location access is blocked. Please type your area." : "Couldn't find your location. Please type your area.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  // The list renders in a portal anchored to the field, so no card/header with overflow:hidden can clip it,
  // and it flips above the field when there is no room below. Focus always stays in the input.
  return (
    <P.Root open={showList} onOpenChange={(o) => { if (!o) setOpen(false); }}>
      <P.Anchor asChild>
        <div ref={anchor} className="relative">
          <MapPin className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${tone === "drop" ? "text-rose-500" : "text-emerald-600"}`} aria-hidden />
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
            className={cn("pl-10", allowCurrent && "pr-11")}
            onChange={(e) => {
              onChange({ label: e.target.value });
              onLocateError?.(null);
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
          {allowCurrent && (
            <button
              type="button"
              onClick={useCurrent}
              // Keep focus in the input so pressing this doesn't count as leaving the field.
              onMouseDown={(e) => e.preventDefault()}
              className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-brand-600 hover:bg-brand-50"
              aria-label="Use my current location"
              title="Use my current location"
            >
              {locating ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <Crosshair className="size-[18px]" />}
            </button>
          )}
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
          className="popover-anim z-[60] w-max min-w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-white py-1 text-ink shadow-[0_12px_32px_-12px_rgb(15_23_42/0.25)]"
        >
          {items.map((s, i) => (
            <div
              key={s}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }}
              className={cn("flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-sm", i === active ? "bg-brand-50 text-brand-800" : "hover:bg-surface")}
            >
              <MapPin className="size-3.5 shrink-0 text-muted" aria-hidden /> <span className="truncate">{s}</span>
            </div>
          ))}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
