"use client";

/* eslint-disable @next/next/no-img-element -- Cloudinary and site photos, sized in the URL */

import Link from "next/link";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Alert, Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveFleetVehicleAction } from "@/modules/admin/fleet-actions";
import { MAX_FLEET_PHOTOS, VIEWS } from "@/modules/admin/fleet-schema";
import { Block, hasValues, NumField, priced, Trip, type Num } from "./crm/price-fields";
import { useCrmForm, type Msg } from "./crm/use-crm-form";
import { TagsInput } from "./fields";
import { IMAGE_TYPES, uploadToCloudinary } from "./image-picker";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "./ui";

export type FleetPhoto = { id: string | null; url: string; width: number; height: number; view: (typeof VIEWS)[number]; alt: string };
export type FleetPlate = { id: string | null; registration_no: string; status: "active" | "maintenance" | "retired"; usedOnTrips?: boolean };
export type FleetLocal = { id: string | null; hours: Num; km: Num; price: Num; extra_km_rate: Num; extra_hour_rate: Num };
export type FleetAirport = { airport_id: string; pickup_id: string | null; pickup: Num; drop_id: string | null; drop: Num; included_km: Num; extra_km_rate: Num };
export interface FleetValue {
  name: string; category_id: string; seats: Num; availability: "available" | "enquiry_only" | "hidden"; is_ac: boolean; is_luxury: boolean;
  seating_layout: string; description: string; amenities: string[]; inclusions: string[]; exclusions: string[];
  photos: FleetPhoto[]; plates: FleetPlate[]; tax_percent: Num;
  round_trip: { id: string | null; per_km: Num; min_km_per_day: Num; driver_allowance_per_day: Num; night_allowance: Num };
  one_way: { id: string | null; per_km: Num; min_km_one_way: Num; driver_allowance_per_day: Num; extra_km_rate: Num };
  local: FleetLocal[]; airports: FleetAirport[];
}

const AVAILABILITY = [{ value: "available", label: "Available to book" }, { value: "enquiry_only", label: "Enquiry only" }, { value: "hidden", label: "Hidden from the website" }];
const VIEW_LABEL: Record<FleetPhoto["view"], string> = { exterior: "Outside", interior: "Inside", seats: "Seats", luggage: "Luggage space", other: "Other" };
const STATUS = [{ value: "active", label: "Active" }, { value: "maintenance", label: "In repair" }, { value: "retired", label: "Not used any more" }];
const thumb = (url: string) => url.replace("/upload/f_auto,q_auto/", "/upload/f_auto,q_auto,c_fill,w_480,h_360/");

/**
 * A vehicle type on the website in one form: details, photos, our own number plates and the prices for every kind
 * of trip. One Save for everything.
 */
export function FleetForm({ id, slug, initial, categories, airports, packages, canUpload }: {
  id: string | null; slug: string | null; initial: FleetValue; categories: { id: string; name: string }[];
  airports: { id: string; code: string; name: string }[]; packages: { label: string; hours: number; km: number }[]; canUpload: boolean;
}) {
  const f = useCrmForm(initial, "fv");
  const { v, set, errors: e, msg, fid } = f;
  const errorKeys = Object.keys(e);
  const shown = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || msg.ok || shown.current === msg) return;
    shown.current = msg;
    const first = Object.keys(e)[0];
    if (first) focusField(fid(first));
  }, [msg, e, fid]);

  /** Change a nested part and drop the error of the field that changed. */
  const change = (path: string, patch: (x: FleetValue) => FleetValue) => { f.setV(patch); f.clearErrors((k) => k === path); };
  const setTrip = (trip: "round_trip" | "one_way", field: string, val: Num) => change(`${trip}.${field}`, (x) => ({ ...x, [trip]: { ...x[trip], [field]: val } }));
  const setLocal = (i: number, field: keyof FleetLocal, val: Num) => change(`local.${i}.${field}`, (x) => ({ ...x, local: x.local.map((p, n) => (n === i ? { ...p, [field]: val } : p)) }));
  const setAirport = (i: number, field: keyof FleetAirport, val: Num) => change(`airports.${i}.${field}`, (x) => ({ ...x, airports: x.airports.map((a, n) => (n === i ? { ...a, [field]: val } : a)) }));
  const addLocal = (hours: Num = null, km: Num = null) => {
    const i = v.local.length;
    f.setV((x) => ({ ...x, local: [...x.local, { id: null, hours, km, price: null, extra_km_rate: null, extra_hour_rate: null }] }));
    setTimeout(() => focusField(fid(`local.${i}.${hours ? "price" : "hours"}`)), 50);
  };
  const quick = packages.filter((p) => !v.local.some((l) => l.hours === p.hours && l.km === p.km));
  const text = (k: "name" | "seating_layout", label: string, opts: { required?: boolean; max: number; placeholder?: string }) => (
    <FormRow label={label} htmlFor={fid(k)} required={opts.required} error={e[k]}>
      <Input id={fid(k)} value={v[k]} maxLength={opts.max} placeholder={opts.placeholder} aria-invalid={e[k] ? true : undefined} onChange={(x) => set({ [k]: x.target.value })} />
    </FormRow>
  );

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const payload = { id, ...v, plates: v.plates.map((p) => ({ id: p.id, registration_no: p.registration_no, status: p.status })) };
    f.save(() => saveFleetVehicleAction(payload), id ? "Vehicle saved" : "Vehicle added", (r) => (id ? f.router.refresh() : f.router.replace(`/admin/fleet/${r.id}`)));
  };
  const status: Msg = errorKeys.length ? { ok: false, text: `${errorKeys.length} ${errorKeys.length === 1 ? "field needs" : "fields need"} fixing` } : msg;

  return (
    <form noValidate onSubmit={submit} className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Vehicle details">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {text("name", "Name", { required: true, max: 80, placeholder: "12 Seater Tempo Traveller" })}
              <FormRow label="Category" htmlFor={fid("category_id")} required error={e.category_id}>
                <Select id={fid("category_id")} value={v.category_id || undefined} placeholder="Choose the category" onValueChange={(c) => change("category_id", (x) => ({ ...x, category_id: c }))}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))} />
              </FormRow>
              <FormRow label="Seats" htmlFor={fid("seats")} required error={e.seats}>
                <Input id={fid("seats")} type="number" min={1} max={80} inputMode="numeric" value={v.seats ?? ""} aria-invalid={e.seats ? true : undefined}
                  onChange={(x) => change("seats", (y) => ({ ...y, seats: x.target.value === "" ? null : Number(x.target.value) }))} />
              </FormRow>
              {text("seating_layout", "Seating layout", { max: 120, placeholder: "2 + 1 pushback seats" })}
              <FormRow label="About this vehicle" htmlFor={fid("description")} error={e.description} wide>
                <Textarea id={fid("description")} rows={3} value={v.description} maxLength={4000} onChange={(x) => set({ description: x.target.value })} />
              </FormRow>
              <FormRow label="Features" htmlFor={fid("amenities")} help="For example: AC, pushback seats, music system." wide>
                <TagsInput id={fid("amenities")} value={v.amenities} onChange={(t) => set({ amenities: t })} />
              </FormRow>
              <FormRow label="Included in the price" htmlFor={fid("inclusions")}>
                <TagsInput id={fid("inclusions")} value={v.inclusions} onChange={(t) => set({ inclusions: t })} />
              </FormRow>
              <FormRow label="Not included" htmlFor={fid("exclusions")}>
                <TagsInput id={fid("exclusions")} value={v.exclusions} onChange={(t) => set({ exclusions: t })} />
              </FormRow>
            </div>
          </Panel>

          <Panel title="Photos" description={`The first photo is the cover on the website. Up to ${MAX_FLEET_PHOTOS}.`}>
            <Photos photos={v.photos} name={v.name} canUpload={canUpload} errors={e} fid={fid}
              onChange={(fn) => { f.setV((x) => ({ ...x, photos: fn(x.photos) })); f.clearErrors((k) => k.startsWith("photos")); }} />
          </Panel>

          <section aria-labelledby="fv-prices-h" className="@container space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-64">
                <h2 id="fv-prices-h" className="text-[15px] font-semibold text-ink">Prices on the website</h2>
                <p className="mt-0.5 text-xs text-muted sm:text-sm">What customers pay for this vehicle. Fill in the trips you offer and leave the rest blank.</p>
              </div>
              <div className="w-48">
                <NumField id={fid("tax_percent")} label="GST added on top" suffix="%" value={v.tax_percent} error={e.tax_percent}
                  onChange={(val) => change("tax_percent", (x) => ({ ...x, tax_percent: val }))} />
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border border-line/80 bg-white p-4 sm:p-5">
              <Block title="Km-based" help="Charged per km, with a minimum per day.">
                <div className="space-y-3">
                  <Trip title="Outstation round trip" offered={priced(v.round_trip.per_km)}
                    onClear={hasValues(v.round_trip) ? () => { f.setV((x) => ({ ...x, round_trip: { ...x.round_trip, per_km: null, min_km_per_day: null, driver_allowance_per_day: null, night_allowance: null } })); f.clearErrors((k) => k.startsWith("round_trip.")); } : undefined}>
                    <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                      <NumField id={fid("round_trip.per_km")} label="Per km" prefix="₹" value={v.round_trip.per_km} error={e["round_trip.per_km"]} onChange={(x) => setTrip("round_trip", "per_km", x)} />
                      <NumField id={fid("round_trip.min_km_per_day")} label="Minimum km per day" suffix="km" whole value={v.round_trip.min_km_per_day} error={e["round_trip.min_km_per_day"]} onChange={(x) => setTrip("round_trip", "min_km_per_day", x)} />
                      <NumField id={fid("round_trip.driver_allowance_per_day")} label="Driver allowance per day" prefix="₹" value={v.round_trip.driver_allowance_per_day} error={e["round_trip.driver_allowance_per_day"]} onChange={(x) => setTrip("round_trip", "driver_allowance_per_day", x)} />
                      <NumField id={fid("round_trip.night_allowance")} label="Night allowance" prefix="₹" value={v.round_trip.night_allowance} error={e["round_trip.night_allowance"]} onChange={(x) => setTrip("round_trip", "night_allowance", x)} />
                    </div>
                  </Trip>
                  <Trip title="Outstation one way" offered={priced(v.one_way.per_km)}
                    onClear={hasValues(v.one_way) ? () => { f.setV((x) => ({ ...x, one_way: { ...x.one_way, per_km: null, min_km_one_way: null, driver_allowance_per_day: null, extra_km_rate: null } })); f.clearErrors((k) => k.startsWith("one_way.")); } : undefined}>
                    <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                      <NumField id={fid("one_way.per_km")} label="Per km" prefix="₹" value={v.one_way.per_km} error={e["one_way.per_km"]} onChange={(x) => setTrip("one_way", "per_km", x)} />
                      <NumField id={fid("one_way.min_km_one_way")} label="Minimum km" suffix="km" whole value={v.one_way.min_km_one_way} error={e["one_way.min_km_one_way"]} onChange={(x) => setTrip("one_way", "min_km_one_way", x)} />
                      <NumField id={fid("one_way.driver_allowance_per_day")} label="Driver allowance per day" prefix="₹" value={v.one_way.driver_allowance_per_day} error={e["one_way.driver_allowance_per_day"]} onChange={(x) => setTrip("one_way", "driver_allowance_per_day", x)} />
                      <NumField id={fid("one_way.extra_km_rate")} label="Extra km" prefix="₹" value={v.one_way.extra_km_rate} error={e["one_way.extra_km_rate"]} onChange={(x) => setTrip("one_way", "extra_km_rate", x)} />
                    </div>
                  </Trip>
                </div>
              </Block>

              <Block title="Hour-based packages" help="Local rental within the city: a fixed price for so many hours and km.">
                <Trip title="Local packages" offered={v.local.some((p) => priced(p.price))}
                  onClear={v.local.length ? () => { f.setV((x) => ({ ...x, local: [] })); f.clearErrors((k) => k.startsWith("local.")); } : undefined}>
                  <div className="space-y-2.5">
                    {v.local.map((p, i) => (
                      <div key={p.id ?? `new-${i}`} className="rounded-lg bg-surface/60 p-3">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-ink/80">{p.hours && p.km ? `${p.hours} hrs / ${p.km} km` : `Package ${i + 1}`}</span>
                          <button type="button" onClick={() => { f.setV((x) => ({ ...x, local: x.local.filter((_, n) => n !== i) })); f.clearErrors((k) => k.startsWith("local.")); }}
                            className="text-xs font-medium text-muted transition-colors hover:text-red-600">Remove</button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-5">
                          <NumField id={fid(`local.${i}.hours`)} label="Hours" suffix="hrs" whole value={p.hours} error={e[`local.${i}.hours`]} onChange={(x) => setLocal(i, "hours", x)} />
                          <NumField id={fid(`local.${i}.km`)} label="Km" suffix="km" whole value={p.km} error={e[`local.${i}.km`]} onChange={(x) => setLocal(i, "km", x)} />
                          <NumField id={fid(`local.${i}.price`)} label="Price" prefix="₹" value={p.price} error={e[`local.${i}.price`]} onChange={(x) => setLocal(i, "price", x)} />
                          <NumField id={fid(`local.${i}.extra_km_rate`)} label="Extra km" prefix="₹" value={p.extra_km_rate} error={e[`local.${i}.extra_km_rate`]} onChange={(x) => setLocal(i, "extra_km_rate", x)} />
                          <NumField id={fid(`local.${i}.extra_hour_rate`)} label="Extra hour" prefix="₹" value={p.extra_hour_rate} error={e[`local.${i}.extra_hour_rate`]} onChange={(x) => setLocal(i, "extra_hour_rate", x)} />
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-2">
                      {quick.map((q) => (
                        <button key={q.label} type="button" onClick={() => addLocal(q.hours, q.km)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink/80 transition-colors hover:border-ink/20 hover:bg-surface">
                          <Plus className="size-3.5" aria-hidden /> {q.hours} hrs / {q.km} km
                        </button>
                      ))}
                      <Button type="button" variant="ghost" size="sm" onClick={() => addLocal()}><Plus aria-hidden /> {quick.length ? "Other package" : "Add a package"}</Button>
                    </div>
                  </div>
                </Trip>
              </Block>

              <Block title="Airport transfers" help="A fixed price to or from each airport, with the km it covers.">
                {airports.length ? (
                  <div className="space-y-3">
                    {v.airports.map((a, i) => {
                      const ap = airports.find((x) => x.id === a.airport_id);
                      return (
                        <Trip key={a.airport_id} title={ap ? `${ap.code} · ${ap.name}` : "Airport"} offered={priced(a.pickup) || priced(a.drop)}
                          onClear={hasValues({ ...a, airport_id: null, pickup_id: null, drop_id: null }) ? () => { f.setV((x) => ({ ...x, airports: x.airports.map((y, n) => (n === i ? { ...y, pickup: null, drop: null, included_km: null, extra_km_rate: null } : y)) })); f.clearErrors((k) => k.startsWith(`airports.${i}.`)); } : undefined}>
                          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                            <NumField id={fid(`airports.${i}.pickup`)} label="Pickup from airport" prefix="₹" value={a.pickup} error={e[`airports.${i}.pickup`]} onChange={(x) => setAirport(i, "pickup", x)} />
                            <NumField id={fid(`airports.${i}.drop`)} label="Drop to airport" prefix="₹" value={a.drop} error={e[`airports.${i}.drop`]} onChange={(x) => setAirport(i, "drop", x)} />
                            <NumField id={fid(`airports.${i}.included_km`)} label="Km included" suffix="km" whole value={a.included_km} error={e[`airports.${i}.included_km`]} onChange={(x) => setAirport(i, "included_km", x)} />
                            <NumField id={fid(`airports.${i}.extra_km_rate`)} label="Extra km" prefix="₹" value={a.extra_km_rate} error={e[`airports.${i}.extra_km_rate`]} onChange={(x) => setAirport(i, "extra_km_rate", x)} />
                          </div>
                        </Trip>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-line px-3.5 py-4 text-sm text-muted">
                    No airports yet. <Link href="/admin/airports/new" className="font-medium text-brand-700 hover:underline">Add an airport</Link> to set transfer prices.
                  </p>
                )}
              </Block>
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="On the website">
            <div className="space-y-4">
              <FormRow label="Availability" htmlFor={fid("availability")}>
                <Select id={fid("availability")} value={v.availability} options={AVAILABILITY} onValueChange={(a) => set({ availability: a as FleetValue["availability"] })} />
              </FormRow>
              <Switch checked={v.is_ac} onCheckedChange={(c) => set({ is_ac: c })} label="AC" />
              <Switch checked={v.is_luxury} onCheckedChange={(c) => set({ is_luxury: c })} label="Luxury" description="Shown with a Luxury label." />
              {slug && (
                <p className="text-xs text-muted">
                  Web address: <a href={`/vehicles/${slug}`} target="_blank" rel="noopener" className="font-medium text-brand-700 hover:underline">/vehicles/{slug}</a>
                </p>
              )}
            </div>
          </Panel>
          <Panel title="Number plates" description="Your own vehicles of this type. Vendors' vehicles are on each vendor."
            action={<Button type="button" variant="ghost" size="sm" onClick={() => f.setV((x) => ({ ...x, plates: [...x.plates, { id: null, registration_no: "", status: "active" }] }))}><Plus aria-hidden /> Add</Button>}>
            {v.plates.length ? (
              <ul className="space-y-2">
                {v.plates.map((p, j) => {
                  const err = e[`plates.${j}.registration_no`];
                  return (
                    <li key={p.id ?? `new-${j}`} className="flex flex-wrap items-start gap-2">
                      <div className="min-w-36 flex-1">
                        <Input id={fid(`plates.${j}.registration_no`)} aria-label={`Number plate ${j + 1}`} aria-invalid={err ? true : undefined} value={p.registration_no} maxLength={20}
                          placeholder="KA 01 AB 1234" className="h-10 text-sm uppercase"
                          onChange={(x) => change(`plates.${j}.registration_no`, (y) => ({ ...y, plates: y.plates.map((q, n) => (n === j ? { ...q, registration_no: x.target.value.toUpperCase() } : q)) }))} />
                        {err && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{err}</p>}
                      </div>
                      <div className="w-36 max-sm:min-w-0 max-sm:flex-1">
                        <Select size="sm" aria-label={`Status of ${p.registration_no || `vehicle ${j + 1}`}`} value={p.status} options={STATUS}
                          onValueChange={(s) => f.setV((y) => ({ ...y, plates: y.plates.map((q, n) => (n === j ? { ...q, status: s as FleetPlate["status"] } : q)) }))} />
                      </div>
                      <Button type="button" variant="danger-ghost" size="icon" className="size-10" aria-label={`Remove ${p.registration_no || "this number plate"}`}
                        title={p.usedOnTrips ? "Used on trips: old bookings keep it as not used any more" : "Remove"}
                        onClick={() => { f.setV((y) => ({ ...y, plates: y.plates.filter((_, n) => n !== j) })); f.clearErrors((k) => k.startsWith("plates.")); }}>
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">No number plates yet.</p>}
          </Panel>
        </div>
      </div>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">{id ? "Save vehicle" : "Add vehicle"}</Button>
        <SaveStatus dirty={f.dirty} msg={status} isNew={!id} />
        {errorKeys.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => focusField(fid(errorKeys[0]!))}>Show</Button>}
      </ActionBar>
    </form>
  );
}

/* ---------- Photos ---------- */

function Photos({ photos, name, canUpload, errors, fid, onChange }: {
  photos: FleetPhoto[]; name: string; canUpload: boolean; errors: Record<string, string>; fid: (k: string) => string;
  onChange: (fn: (p: FleetPhoto[]) => FleetPhoto[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const room = MAX_FLEET_PHOTOS - photos.length;
  const move = (i: number, by: number) => onChange((p) => {
    const next = [...p];
    const [x] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + by)), 0, x!);
    return next;
  });
  const upload = async (files: File[]) => {
    const list = files.slice(0, Math.max(0, room));
    setMsg(files.length > list.length ? `Only ${MAX_FLEET_PHOTOS} photos fit, so ${files.length - list.length} ${files.length - list.length === 1 ? "was" : "were"} left out.` : null);
    for (const [n, file] of list.entries()) {
      setBusy(list.length - n);
      try {
        const up = await uploadToCloudinary(file, "fleet");
        onChange((p) => (p.length < MAX_FLEET_PHOTOS ? [...p, { id: null, url: up.url, width: up.width, height: up.height, view: p.length ? "other" : "exterior", alt: name.trim() || "Vehicle photo" }] : p));
      } catch (err) {
        setMsg((err as Error).message === "Cloudinary is not configured" ? "Photo upload is not set up on this site yet." : (err as Error).message);
      }
    }
    setBusy(0);
  };
  const listError = errors.photos;

  return (
    <div>
      {photos.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((p, i) => {
            const altError = errors[`photos.${i}.alt`];
            return (
              <li key={p.id ?? `${i}-${p.url}`} className="overflow-hidden rounded-xl border border-line/80">
                <div className="relative aspect-[4/3] bg-surface">
                  <img src={thumb(p.url)} alt={p.alt} className="size-full object-cover" />
                  {i === 0 && <span className="absolute top-2 left-2 rounded-md bg-ink/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">Cover</span>}
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button type="button" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}
                      className="grid size-7 place-items-center rounded-full bg-ink/70 text-white transition-colors hover:bg-ink/90 disabled:opacity-40"><ArrowLeft className="size-3.5" aria-hidden /></button>
                    <button type="button" aria-label={`Move photo ${i + 1} later`} disabled={i === photos.length - 1} onClick={() => move(i, 1)}
                      className="grid size-7 place-items-center rounded-full bg-ink/70 text-white transition-colors hover:bg-ink/90 disabled:opacity-40"><ArrowRight className="size-3.5" aria-hidden /></button>
                    <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange((x) => x.filter((_, n) => n !== i))}
                      className="grid size-7 place-items-center rounded-full bg-ink/70 text-white transition-colors hover:bg-red-600"><X className="size-3.5" aria-hidden /></button>
                  </div>
                </div>
                <div className="space-y-2 p-2.5">
                  <Select size="sm" aria-label={`What photo ${i + 1} shows`} value={p.view} options={VIEWS.map((x) => ({ value: x, label: VIEW_LABEL[x] }))}
                    onValueChange={(x) => onChange((all) => all.map((y, n) => (n === i ? { ...y, view: x as FleetPhoto["view"] } : y)))} />
                  <Input id={fid(`photos.${i}.alt`)} aria-label={`Caption for photo ${i + 1}`} aria-invalid={altError ? true : undefined} value={p.alt} maxLength={160}
                    placeholder="Caption, e.g. pushback seats" className="h-10 text-sm" onChange={(x) => onChange((all) => all.map((y, n) => (n === i ? { ...y, alt: x.target.value } : y)))} />
                  {altError && <p role="alert" className="text-xs font-medium text-red-600">{altError}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canUpload ? (
        <button type="button" onClick={() => input.current?.click()} disabled={busy > 0 || room <= 0}
          className={cn("flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-5 text-sm font-medium text-muted transition-colors hover:border-ink/25 hover:bg-surface/60 hover:text-ink disabled:opacity-60", photos.length > 0 && "mt-3")}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
          {busy ? `Uploading ${busy}` : room > 0 ? "Add photos" : "Photo limit reached"}
        </button>
      ) : <p className={cn("text-xs text-muted", photos.length > 0 && "mt-3")}>Photo upload is not set up on this site yet.</p>}
      <input ref={input} type="file" multiple accept={IMAGE_TYPES.join(",")} className="hidden" tabIndex={-1} aria-hidden
        onChange={(ev) => { const files = [...(ev.target.files ?? [])]; ev.target.value = ""; if (files.length) void upload(files); }} />
      {msg && <p role="alert" className="mt-2 text-xs text-red-600">{msg}</p>}
      {listError && <Alert tone="error" className="mt-2">{listError}</Alert>}
      {!photos.length && !canUpload && <Badge tone="slate" className="mt-2">No photos</Badge>}
    </div>
  );
}
