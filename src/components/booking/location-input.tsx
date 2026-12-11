"use client";

import * as P from "@radix-ui/react-popover";
import { MapPin, PenLine } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { Place } from "@/modules/bookings/schemas";
import { cn } from "@/lib/utils";
import { keepsPlace, localMatches, offerTyped, suggestionsFromGoogle, type Suggestion } from "./place-suggestions";

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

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
  return suggestionsFromGoogle(await res.json());
}

/**
 * A place field with two ways to fill it: pick a Google suggestion, or keep the address exactly as typed (the last
 * row of the list). Google can't find every house number or landmark, so typed text is always accepted, even without
 * choosing that row. Used by the website's booking forms and by every pickup and drop field in the admin.
 */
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
  /** The Google place behind the text, so a flat number or landmark typed after it keeps its exact location. */
  const picked = useRef<{ label: string; placeId: string } | null>(null);
  const typed = offerTyped(text, items);
  const count = items.length + (typed ? 1 : 0);
  const showList = open && count > 0;
  const fromGoogle = Boolean(MAPS_KEY) && items.length > 0;
  const pin = tone === "drop" ? "text-[color:var(--pin-drop)]" : "text-[color:var(--pin-pickup)]";

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2) { setItems([]); setActive(-1); return; }
    if (!MAPS_KEY) { setItems(localMatches(q)); setActive(-1); return; }
    const t = setTimeout(() => {
      abort.current?.abort();
      abort.current = new AbortController();
      placesAutocomplete(q, abort.current.signal).then((r) => { setItems(r); setActive(-1); }).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [text, open]);

  const close = () => { setOpen(false); setActive(-1); };
  const choose = (s: Suggestion) => {
    picked.current = s.placeId ? { label: s.label, placeId: s.placeId } : null;
    onChange({ label: s.label, ...(s.placeId ? { placeId: s.placeId } : {}) });
    close();
  };
  // The typed text is already the value: "Use this address as typed" confirms it and closes the list.
  const pick = (i: number) => (i < items.length ? choose(items[i]!) : close());
  const rowClass = (i: number) => cn("flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5", i === active ? "bg-brand-50" : "hover:bg-surface");
  const mainClass = (i: number) => cn("block truncate text-sm font-medium", i === active ? "text-brand-800" : "text-ink");

  // The list renders in a portal anchored to the field, so no card/header with overflow:hidden can clip it,
  // and it flips above the field when there is no room below. Focus always stays in the input.
  return (
    <P.Root open={showList} onOpenChange={(o) => { if (!o) close(); }}>
      <P.Anchor asChild>
        <div ref={anchor} className="relative">
          <MapPin className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${pin}`} aria-hidden />
          <Input
            {...inputProps}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            placeholder={placeholder}
            value={text}
            className="pl-10"
            onChange={(e) => {
              const label = e.target.value;
              // Typing replaces a picked place, unless it only adds to it (a flat number, a landmark).
              const base = picked.current ?? (value?.placeId ? { label: value.label, placeId: value.placeId } : null);
              const keep = Boolean(base && value?.placeId === base.placeId && keepsPlace(label, base));
              picked.current = keep ? base : null;
              onChange(keep ? { label, placeId: base!.placeId } : { label });
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              setTimeout(() => setOpen(false), 120);
              onBlur?.();
            }}
            onKeyDown={(e) => {
              if (!showList) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % count); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? count - 1 : a - 1)); }
              else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(active); }
              else if (e.key === "Escape") close();
            }}
          />
        </div>
      </P.Anchor>
      <P.Portal>
        <P.Content
          id={listId}
          role="listbox"
          aria-label="Places"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => { if (anchor.current?.contains(e.target as Node)) e.preventDefault(); }}
          data-lenis-prevent
          className="popover-anim z-[60] max-h-[var(--radix-popover-content-available-height)] w-max min-w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-line bg-white py-1 text-ink [box-shadow:var(--pop-shadow)]"
        >
          {items.map((s, i) => (
            <div key={`${s.label}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }} className={rowClass(i)}>
              <MapPin className={cn("mt-0.5 size-4 shrink-0", pin)} aria-hidden />
              <span className="min-w-0">
                <span className={mainClass(i)}>{s.main}</span>
                {s.secondary && <span className="block truncate text-xs text-muted">{s.secondary}</span>}
              </span>
            </div>
          ))}
          {/* Google requires its attribution wherever Places results are shown without a Google map. */}
          {fromGoogle && <p aria-hidden className="px-3.5 pt-0.5 pb-1.5 text-right text-[11px] text-muted">Powered by Google</p>}
          {typed && (
            <div id={`${listId}-${items.length}`} role="option" aria-selected={active === items.length}
              onMouseDown={(e) => { e.preventDefault(); close(); }}
              className={cn(rowClass(items.length), items.length > 0 && "border-t border-line/70")}>
              <PenLine className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0">
                <span className={mainClass(items.length)}>{text.trim()}</span>
                <span className="block text-xs text-muted">Use this address as typed</span>
              </span>
            </div>
          )}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
