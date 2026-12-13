"use client";

import * as P from "@radix-ui/react-popover";
import { MapPin, PenLine } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { Place } from "@/modules/bookings/schemas";
import { cn } from "@/lib/utils";
import { keepsPlace, localMatches, offerTyped, type AddressParts, type Suggestion } from "./place-suggestions";

/** Set when the server says Google search isn't set up, so the fields stop asking and use the short list. */
let googleOff = false;

/**
 * Google Maps suggestions for any address, landmark or town in India, ranked near Bangalore first, asked through the
 * website's server (/api/places), so no Google key reaches the browser. The same rules apply to pickup and drop. The
 * place id goes with the choice, so the server measures the road distance exactly. Null when Google can't answer.
 */
async function placesAutocomplete(input: string, signal: AbortSignal): Promise<Suggestion[] | null> {
  const res = await fetch("/api/places", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input }),
  });
  if (res.status === 503) googleOff = true;
  if (!res.ok) return null;
  return ((await res.json()) as { suggestions?: Suggestion[] }).suggestions ?? [];
}

/** The full postal address of a picked Google place, with its PIN code, asked through the website's server. */
async function placeAddress(placeId: string): Promise<AddressParts | null> {
  const res = await fetch("/api/places", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ placeId }),
  }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json().catch(() => null)) as { address?: AddressParts } | null)?.address ?? null;
}

/**
 * A place field with two ways to fill it: pick a Google suggestion, or keep the address exactly as typed (the last
 * row of the list). Google can't find every house number or landmark, so typed text is always accepted, even without
 * choosing that row. Used by the website's booking forms and by every pickup and drop field in the admin.
 */
export function LocationInput({ value, onChange, onPick, placeholder, inputProps, onBlur, tone = "pickup" }: {
  value: Place | undefined;
  onChange: (p: Place) => void;
  /** Called after a Google suggestion is chosen, with that suggestion. */
  onPick?: (s: Suggestion) => void;
  onBlur?: () => void;
  placeholder: string;
  /** Icon colour: green pin for where the trip starts, red pin for where it ends, grey for any other address. */
  tone?: "pickup" | "drop" | "address";
  inputProps: Record<string, unknown> & { id: string };
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  /** Whether the suggestions on show came from Google, which then needs its attribution under them. */
  const [google, setGoogle] = useState(false);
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
  const fromGoogle = google && items.length > 0;
  const pin = tone === "drop" ? "text-[color:var(--pin-drop)]" : tone === "address" ? "text-muted" : "text-[color:var(--pin-pickup)]";

  useEffect(() => {
    const q = text.trim();
    const show = (list: Suggestion[], fromGoogle: boolean) => { setItems(list); setGoogle(fromGoogle); setActive(-1); };
    if (!open || q.length < 2) { show([], false); return; }
    if (googleOff) { show(localMatches(q), false); return; }
    const t = setTimeout(() => {
      abort.current?.abort();
      const ask = (abort.current = new AbortController());
      // When Google can't answer (not set up, too many searches, no network), the short list keeps the field useful.
      placesAutocomplete(q, ask.signal)
        .then((r) => show(r ?? localMatches(q), r !== null))
        .catch(() => { if (!ask.signal.aborted) show(localMatches(q), false); });
    }, 250);
    return () => clearTimeout(t);
  }, [text, open]);

  const close = () => { setOpen(false); setActive(-1); };
  const choose = (s: Suggestion) => {
    picked.current = s.placeId ? { label: s.label, placeId: s.placeId } : null;
    onChange({ label: s.label, ...(s.placeId ? { placeId: s.placeId } : {}) });
    close();
    onPick?.(s);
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
          aria-label={fromGoogle ? "Places from Google Maps" : "Places"}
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
          {/* Google's rule for suggestions shown without a Google map: the words "Google Maps" under them, unchanged and
              untranslated, on one line, 12 to 16 px, regular weight, grey #5E5E5E. Screen readers get it from the list's name. */}
          {fromGoogle && (
            <p aria-hidden translate="no" className="px-3.5 pt-1 pb-2 text-right text-xs font-normal tracking-normal whitespace-nowrap text-[#5E5E5E]">
              Google Maps
            </p>
          )}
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

/**
 * An address kept as plain text, with the same Google Maps search: billing, vendor and business addresses. Picking a
 * suggestion then fills in Google's full postal address with its PIN code, or hands it over in parts to `onAddress`
 * (Settings keeps street, city, state and PIN apart). Anything typed is kept as it is. The field is one line, so line
 * breaks in addresses saved before show as commas.
 */
export function AddressInput({ id, value, onChange, onAddress, placeholder = "Search or type the address", invalid, maxLength = 400 }: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onAddress?: (a: AddressParts) => void;
  placeholder?: string;
  invalid?: boolean;
  maxLength?: number;
}) {
  const shown = value.replace(/\s*\n+\s*/g, ", ");
  const latest = useRef(shown);
  useEffect(() => { latest.current = shown; }, [shown]);
  const fill = (s: Suggestion) => {
    if (!s.placeId) return;
    void placeAddress(s.placeId).then((a) => {
      // Only while the field still shows the picked place: anything typed since then wins.
      if (!a || latest.current !== s.label) return;
      if (onAddress) onAddress(a);
      else if (a.full) onChange(a.full.slice(0, maxLength));
    });
  };
  return (
    <LocationInput value={{ label: shown }} onChange={(p) => onChange(p.label)} onPick={fill} tone="address" placeholder={placeholder}
      inputProps={{ id, maxLength, "aria-invalid": invalid || undefined }} />
  );
}
