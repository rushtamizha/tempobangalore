"use client";

/* eslint-disable @next/next/no-img-element -- Cloudinary thumbnails, sized in the URL */

import { ChevronDown, ImagePlus, Loader2, Plus, Star, Trash2, Truck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IMAGE_TYPES, uploadRaw } from "@/components/admin/image-picker";
import { RowMenu } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveVendorAction, verifyVendorPhotoAction } from "@/modules/crm/actions/vendors";
import {
  blankAirport, blankLocal, blankOneWay, blankRoundTrip, emptyFleetItem, MAX_PHOTOS, priceLines, tripsPriced,
  type FleetItem, type LocalPrice, type Num, type VendorPlate,
} from "@/modules/crm/vendor-fleet";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "../ui";
import { Block, hasValues, NumField, priced, Trip } from "./price-fields";
import { useCrmForm, type Msg } from "./use-crm-form";

export interface VendorValue {
  name: string; contact_person: string; phone: string; whatsapp: string; email: string; city: string; address: string;
  gstin: string; pan: string; bank_details: string; upi_id: string; is_active: boolean; notes: string;
  fleet: FleetItem[];
}
type Model = { id: string; name: string; seats: number };
type Pkg = { label: string; hours: number; km: number };
type Change = (fn: (x: FleetItem) => FleetItem) => void;

const STATUS = [{ value: "active", label: "Active" }, { value: "maintenance", label: "In repair" }, { value: "retired", label: "Not used any more" }];
/** A smaller Cloudinary copy for thumbnails. */
const thumb = (url: string, w: number, h: number) => url.replace("/upload/f_auto,q_auto/", `/upload/f_auto,q_auto,c_fill,w_${w},h_${h}/`);

async function uploadVendorPhoto(file: File) {
  const r = await verifyVendorPhotoAction(await uploadRaw(file, "vendors"));
  if (!r.ok) throw new Error(r.error);
  if (!r.data) throw new Error("Upload failed");
  return r.data.url;
}

/**
 * A vendor in one form: their details, one card per vehicle type (number plates, photos and the price of every kind
 * of trip), and payment details. One Save for everything.
 */
export function VendorForm({ id, initial, models, packages, canUpload }: {
  id: string | null; initial: VendorValue; models: Model[]; packages: Pkg[]; canUpload: boolean;
}) {
  const f = useCrmForm(initial, "vd");
  const { v, set, errors: e, msg, fid } = f;
  const fresh = useRef(0);
  const [open, setOpen] = useState<Set<string>>(() => new Set(initial.fleet.length <= 1 ? initial.fleet.map((x) => x.key) : []));
  const errorKeys = Object.keys(e);

  // After a failed save, go to the first problem. Cards with an error open in the same render, so the field exists.
  const shown = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || msg.ok || shown.current === msg) return;
    shown.current = msg;
    const first = Object.keys(e)[0];
    if (first) focusField(fid(first));
  }, [msg, e, fid]);

  const text = (k: keyof VendorValue, label: string, opts: { required?: boolean; max?: number; inputMode?: "tel" | "email"; upper?: boolean } = {}) => (
    <FormRow label={label} htmlFor={f.fid(String(k))} required={opts.required} error={e[String(k)]}>
      <Input id={f.fid(String(k))} value={String(v[k] ?? "")} maxLength={opts.max ?? 120} inputMode={opts.inputMode} className={opts.upper ? "uppercase" : undefined}
        aria-invalid={e[String(k)] ? true : undefined}
        onChange={(x) => set({ [k]: opts.upper ? x.target.value.toUpperCase() : x.target.value } as Partial<VendorValue>)} />
    </FormRow>
  );
  const updateItem = (key: string, fn: (x: FleetItem) => FleetItem) => f.setV((p) => ({ ...p, fleet: p.fleet.map((x) => (x.key === key ? fn(x) : x)) }));
  const toggle = (key: string) => setOpen((s) => { const next = new Set(s); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const addItem = () => {
    const key = `new-${++fresh.current}`;
    const at = v.fleet.length;
    f.setV((p) => ({ ...p, fleet: [...p.fleet, emptyFleetItem(key)] }));
    setOpen((s) => new Set(s).add(key));
    setTimeout(() => focusField(f.fid(`fleet.${at}.model_id`)), 50);
  };
  const removeItem = (key: string) => {
    f.setV((p) => ({ ...p, fleet: p.fleet.filter((x) => x.key !== key) }));
    // Errors point at cards by position, which just moved.
    f.clearErrors((k) => k.startsWith("fleet."));
  };
  const taken = new Set(v.fleet.map((x) => x.model_id).filter(Boolean));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const payload = {
      id, name: v.name, contact_person: v.contact_person, phone: v.phone, whatsapp: v.whatsapp, email: v.email, city: v.city, address: v.address,
      gstin: v.gstin, pan: v.pan, bank_details: v.bank_details, upi_id: v.upi_id, is_active: v.is_active, notes: v.notes,
      fleet: v.fleet.map((x) => ({
        model_id: x.model_id, cover: x.cover, photos: x.photos,
        vehicles: x.vehicles.map((p) => ({ id: p.id, registration_no: p.registration_no, status: p.status })),
        round_trip: x.round_trip, one_way: x.one_way, local: x.local, airport: x.airport,
      })),
    };
    f.save(() => saveVendorAction(payload), id ? "Vendor saved" : "Vendor added", (r) => (id ? f.router.refresh() : f.router.replace(`/admin/vendors/${r.id}`)));
  };
  const status: Msg = errorKeys.length ? { ok: false, text: `${errorKeys.length} ${errorKeys.length === 1 ? "field needs" : "fields need"} fixing` } : f.msg;

  return (
    <form noValidate onSubmit={submit} className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Vendor details" description="Name, contact person and how to reach them.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {text("name", "Vendor or business name", { required: true })}
              {text("contact_person", "Contact person", { max: 80 })}
              {text("phone", "Phone", { max: 20, inputMode: "tel" })}
              {text("whatsapp", "WhatsApp number", { max: 20, inputMode: "tel" })}
              {text("email", "Email", { inputMode: "email" })}
              {text("city", "City", { max: 60 })}
              <FormRow label="Address" htmlFor={f.fid("address")} error={e.address} wide>
                <Textarea id={f.fid("address")} rows={2} value={v.address} maxLength={300} onChange={(x) => set({ address: x.target.value })} />
              </FormRow>
            </div>
          </Panel>

          <section aria-labelledby="vd-fleet-h" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-64">
                <h2 id="vd-fleet-h" className="text-[15px] font-semibold text-ink">Vehicles and prices</h2>
                <p className="mt-0.5 text-xs text-muted sm:text-sm">One card for each vehicle type this vendor sends: its number plates, photos and the price of every kind of trip.</p>
              </div>
              {v.fleet.length > 0 && <Button type="button" size="sm" variant="outline" onClick={addItem}><Plus aria-hidden /> Add vehicle type</Button>}
            </div>
            {v.fleet.length ? v.fleet.map((item, i) => (
              <FleetCard key={item.key} item={item} index={i} open={open.has(item.key)} onToggle={() => toggle(item.key)}
                onChange={(fn) => updateItem(item.key, fn)} onRemove={() => removeItem(item.key)} models={models} taken={taken}
                packages={packages} canUpload={canUpload} errors={e} fid={f.fid} clearErrors={f.clearErrors} />
            )) : (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center">
                <span className="mb-3 grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700"><Truck className="size-5" aria-hidden /></span>
                <p className="text-sm font-semibold text-ink">No vehicles yet</p>
                <p className="mt-1 max-w-sm text-xs text-muted">Add each vehicle type this vendor sends. Its number plates, photos and prices go in the same card.</p>
                <Button type="button" size="sm" className="mt-4" onClick={addItem}><Plus aria-hidden /> Add vehicle type</Button>
              </div>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Status" description="Switch off vendors you no longer work with.">
            <Switch checked={v.is_active} onCheckedChange={(c) => set({ is_active: c })} label="Active" description="Only active vendors are offered when you assign a trip." />
          </Panel>
          <Panel title="Payment details" description="For paying the vendor.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1">
              {text("upi_id", "UPI ID", { max: 60 })}
              {text("gstin", "GSTIN", { max: 15, upper: true })}
              {text("pan", "PAN", { max: 10, upper: true })}
              {/* Full width beside the details on tablets; the side column is one field wide on large screens. */}
              <div className="min-w-0 md:col-span-2 xl:col-span-1">
                <FormRow label="Bank account (name, number, IFSC)" htmlFor={f.fid("bank_details")} error={e.bank_details}>
                  <Textarea id={f.fid("bank_details")} rows={3} value={v.bank_details} maxLength={300} onChange={(x) => set({ bank_details: x.target.value })} />
                </FormRow>
              </div>
              <div className="min-w-0 md:col-span-2 xl:col-span-1">
                <FormRow label="Internal notes" htmlFor={f.fid("notes")} error={e.notes}>
                  <Textarea id={f.fid("notes")} rows={3} value={v.notes} maxLength={2000} onChange={(x) => set({ notes: x.target.value })} />
                </FormRow>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">{id ? "Save vendor" : "Add vendor"}</Button>
        <SaveStatus dirty={f.dirty} msg={status} isNew={!id} />
        {errorKeys.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => focusField(f.fid(errorKeys[0]!))}>Show</Button>}
      </ActionBar>
    </form>
  );
}

/* ---------- One vehicle type ---------- */

function FleetCard({ item, index: i, open, onToggle, onChange, onRemove, models, taken, packages, canUpload, errors, fid, clearErrors }: {
  item: FleetItem; index: number; open: boolean; onToggle: () => void; onChange: Change; onRemove: () => void; models: Model[]; taken: Set<string>;
  packages: Pkg[]; canUpload: boolean; errors: Record<string, string>; fid: (k: string) => string; clearErrors: (match?: (k: string) => boolean) => void;
}) {
  const at = (path: string) => `fleet.${i}.${path}`;
  const err = (path: string) => errors[at(path)];
  const errCount = Object.keys(errors).filter((k) => k.startsWith(at(""))).length;
  const isOpen = open || errCount > 0;
  const model = models.find((m) => m.id === item.model_id);
  const plates = item.vehicles.length;
  const lines = priceLines(item);
  const cover = item.cover || item.photos[0];
  const sub = [model && `${model.seats} seats`, plates ? `${plates} ${plates === 1 ? "vehicle" : "vehicles"}` : "No number plate yet", `${tripsPriced(item)} of 4 trips priced`].filter(Boolean).join(" · ");

  /** Change one field and drop its error. */
  const change = (path: string, fn: (x: FleetItem) => FleetItem) => { onChange(fn); clearErrors((k) => k === at(path)); };
  const setPrice = (trip: "round_trip" | "one_way" | "airport", field: string, val: Num) =>
    change(`${trip}.${field}`, (x) => ({ ...x, [trip]: { ...x[trip], [field]: val } }));
  const clearTrip = (trip: "round_trip" | "one_way" | "airport" | "local") => {
    onChange((x) => ({ ...x, round_trip: trip === "round_trip" ? blankRoundTrip() : x.round_trip, one_way: trip === "one_way" ? blankOneWay() : x.one_way,
      airport: trip === "airport" ? blankAirport() : x.airport, local: trip === "local" ? [] : x.local }));
    clearErrors((k) => k.startsWith(at(`${trip}.`)));
  };
  const setPlate = (j: number, patch: Partial<VendorPlate>) =>
    change(`vehicles.${j}.registration_no`, (x) => ({ ...x, vehicles: x.vehicles.map((p, n) => (n === j ? { ...p, ...patch } : p)) }));
  const removePlate = (j: number) => {
    onChange((x) => ({ ...x, vehicles: x.vehicles.filter((_, n) => n !== j) }));
    clearErrors((k) => k.startsWith(at("vehicles.")));
  };
  const setLocal = (k: number, field: keyof LocalPrice, val: Num) =>
    change(`local.${k}.${field}`, (x) => ({ ...x, local: x.local.map((p, n) => (n === k ? { ...p, [field]: val } : p)) }));
  const addLocal = (hours: Num = null, km: Num = null) => {
    const k = item.local.length;
    onChange((x) => ({ ...x, local: [...x.local, blankLocal(hours, km)] }));
    setTimeout(() => focusField(fid(at(`local.${k}.${hours ? "package_price" : "package_hours"}`))), 50);
  };
  const removeLocal = (k: number) => {
    onChange((x) => ({ ...x, local: x.local.filter((_, n) => n !== k) }));
    clearErrors((key) => key.startsWith(at("local.")));
  };
  const quick = packages.filter((p) => !item.local.some((l) => l.package_hours === p.hours && l.package_km === p.km));
  const field = (trip: "round_trip" | "one_way" | "airport", name: string, label: string, unit: { prefix?: string; suffix?: string; whole?: boolean } = { prefix: "₹" }) => (
    <NumField id={fid(at(`${trip}.${name}`))} label={label} value={(item[trip] as unknown as Record<string, Num>)[name] ?? null} error={err(`${trip}.${name}`)}
      onChange={(val) => setPrice(trip, name, val)} {...unit} />
  );

  return (
    <article className={cn("@container overflow-hidden rounded-2xl border bg-white", errCount ? "border-red-300" : "border-line")}>
      <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface text-muted ring-1 ring-line">
          {cover ? <img src={thumb(cover, 96, 96)} alt="" className="size-full object-cover" /> : <Truck className="size-5" aria-hidden />}
        </span>
        <h3 className="min-w-0 flex-1">
          <button type="button" onClick={onToggle} aria-expanded={isOpen} className="flex w-full min-w-0 items-center gap-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink sm:text-[15px]">{model?.name ?? "New vehicle type"}</span>
              <span className="block truncate text-xs font-normal text-muted">{sub}</span>
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
          </button>
        </h3>
        {errCount > 0 && <Badge tone="red" className="shrink-0">{errCount} to fix</Badge>}
        <RowMenu label={`More for ${model?.name ?? "this vehicle type"}`} items={[{ label: "Remove vehicle type", tone: "danger", icon: <Trash2 />, onSelect: onRemove }]} />
      </div>

      {!isOpen && (
        <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-2.5 sm:px-5">
          {lines.length
            ? lines.map((l) => <span key={l} className="rounded-md bg-surface px-2 py-0.5 text-xs text-ink/80 tabular-nums">{l}</span>)
            : <span className="text-xs text-muted">No prices yet</span>}
        </div>
      )}

      {isOpen && (
        <div className="space-y-6 border-t border-line px-4 py-4 sm:px-5 sm:py-5">
          <div className="max-w-md">
            <FormRow label="Vehicle type" htmlFor={fid(at("model_id"))} required error={err("model_id")}>
              <Select id={fid(at("model_id"))} value={item.model_id || undefined} placeholder="Choose the vehicle type"
                onValueChange={(m) => change("model_id", (x) => ({ ...x, model_id: m }))}
                options={models.map((m) => ({ value: m.id, label: m.name, hint: `${m.seats} seats`, disabled: taken.has(m.id) && m.id !== item.model_id }))} />
            </FormRow>
          </div>

          <Block title="Number plates" help="One for each vehicle of this type. You can add it later, before the vehicle goes on a trip."
            action={<Button type="button" variant="ghost" size="sm" onClick={() => onChange((x) => ({ ...x, vehicles: [...x.vehicles, { id: null, registration_no: "", status: "active" }] }))}><Plus aria-hidden /> Add number plate</Button>}>
            {plates ? (
              <ul className="space-y-2">
                {item.vehicles.map((p, j) => {
                  const perr = err(`vehicles.${j}.registration_no`);
                  return (
                    <li key={p.id ?? `new-${j}`} className="flex flex-wrap items-start gap-2">
                      <div className="min-w-40 flex-1">
                        <Input id={fid(at(`vehicles.${j}.registration_no`))} aria-label={`Number plate ${j + 1}`} aria-invalid={perr ? true : undefined} value={p.registration_no}
                          maxLength={20} placeholder="KA 01 AB 1234" className="h-10 text-sm uppercase" onChange={(ev) => setPlate(j, { registration_no: ev.target.value.toUpperCase() })} />
                        {perr && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{perr}</p>}
                      </div>
                      <div className="w-44 max-sm:min-w-0 max-sm:flex-1">
                        <Select size="sm" aria-label={`Status of ${p.registration_no || `vehicle ${j + 1}`}`} value={p.status} options={STATUS}
                          onValueChange={(s) => setPlate(j, { status: s as VendorPlate["status"] })} />
                      </div>
                      <Button type="button" variant="danger-ghost" size="icon" className="size-10" aria-label={`Remove ${p.registration_no || "this number plate"}`}
                        title={p.usedOnTrips ? "Used on trips: old bookings keep it as not used any more" : "Remove"} onClick={() => removePlate(j)}>
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">No number plate yet.</p>}
          </Block>

          <Block title="Photos" help={`A cover photo and up to ${MAX_PHOTOS} more: inside, seats, boot space and other angles.`}>
            <Photos item={item} canUpload={canUpload} onChange={onChange}
              error={err("cover") ?? err("photos") ?? Object.entries(errors).find(([k]) => k.startsWith(at("photos.")))?.[1]} />
          </Block>

          <Block title="Prices" help="What the vendor charges us for this vehicle, before GST. Fill in the trips they offer and leave the rest blank.">
            <div className="space-y-3">
              <Trip title="Outstation round trip" offered={priced(item.round_trip.per_km)} onClear={hasValues(item.round_trip) ? () => clearTrip("round_trip") : undefined}>
                <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                  {field("round_trip", "per_km", "Per km")}
                  {field("round_trip", "min_km_per_day", "Minimum km per day", { suffix: "km", whole: true })}
                  {field("round_trip", "driver_allowance_per_day", "Driver allowance per day")}
                  {field("round_trip", "night_allowance", "Night allowance")}
                </div>
              </Trip>
              <Trip title="Outstation one way" offered={priced(item.one_way.per_km)} onClear={hasValues(item.one_way) ? () => clearTrip("one_way") : undefined}>
                <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                  {field("one_way", "per_km", "Per km")}
                  {field("one_way", "min_km_one_way", "Minimum km", { suffix: "km", whole: true })}
                  {field("one_way", "driver_allowance_per_day", "Driver allowance per day")}
                  {field("one_way", "extra_km_rate", "Extra km")}
                </div>
              </Trip>
              <Trip title="Local packages" offered={item.local.some((p) => priced(p.package_price))} onClear={item.local.length ? () => clearTrip("local") : undefined}>
                <div className="space-y-2.5">
                  {item.local.map((p, k) => (
                    <div key={p.id ?? `new-${k}`} className="rounded-lg bg-surface/60 p-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-ink/80">{p.package_hours && p.package_km ? `${p.package_hours} hrs / ${p.package_km} km` : `Package ${k + 1}`}</span>
                        <button type="button" onClick={() => removeLocal(k)} className="text-xs font-medium text-muted transition-colors hover:text-red-600">Remove</button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-5">
                        {(["package_hours", "package_km", "package_price", "extra_km_rate", "extra_hour_rate"] as const).map((name) => (
                          <NumField key={name} id={fid(at(`local.${k}.${name}`))} value={p[name]} error={err(`local.${k}.${name}`)} onChange={(val) => setLocal(k, name, val)}
                            {...({ package_hours: { label: "Hours", suffix: "hrs", whole: true }, package_km: { label: "Km", suffix: "km", whole: true }, package_price: { label: "Price", prefix: "₹" },
                              extra_km_rate: { label: "Extra km", prefix: "₹" }, extra_hour_rate: { label: "Extra hour", prefix: "₹" } } as const)[name]} />
                        ))}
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
              <Trip title="Airport transfer" offered={priced(item.airport.airport_price)} onClear={hasValues(item.airport) ? () => clearTrip("airport") : undefined}>
                <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @2xl:grid-cols-4">
                  {field("airport", "airport_price", "Transfer price")}
                  {field("airport", "airport_included_km", "Km included", { suffix: "km", whole: true })}
                  {field("airport", "extra_km_rate", "Extra km")}
                </div>
              </Trip>
            </div>
          </Block>
        </div>
      )}
    </article>
  );
}

/* ---------- Photos ---------- */

function Photos({ item, canUpload, onChange, error }: { item: FleetItem; canUpload: boolean; onChange: Change; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ target: "cover" | "more"; left: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const room = MAX_PHOTOS - item.photos.length;
  const target = useRef<"cover" | "more">("more");

  const pick = (t: "cover" | "more") => {
    target.current = t;
    if (!input.current) return;
    input.current.multiple = t === "more";
    input.current.click();
  };
  const upload = async (files: File[]) => {
    const t = target.current;
    const list = t === "cover" ? files.slice(0, 1) : files.slice(0, Math.max(0, room));
    setMsg(t === "more" && files.length > list.length ? `Only ${MAX_PHOTOS} photos fit, so ${files.length - list.length} ${files.length - list.length === 1 ? "was" : "were"} left out.` : null);
    for (const [n, file] of list.entries()) {
      setBusy({ target: t, left: list.length - n });
      try {
        const url = await uploadVendorPhoto(file);
        onChange((x) => (t === "cover" ? { ...x, cover: url } : x.photos.length < MAX_PHOTOS ? { ...x, photos: [...x.photos, url] } : x));
      } catch (err) {
        setMsg((err as Error).message === "Cloudinary is not configured" ? "Photo upload is not set up on this site yet." : (err as Error).message);
      }
    }
    setBusy(null);
  };
  const overlay = "absolute grid place-items-center rounded-full bg-ink/70 text-white transition-colors hover:bg-ink/90";

  return (
    <div>
      <div className="flex flex-wrap gap-2.5">
        <div className="relative h-28 w-40 overflow-hidden rounded-xl border border-line bg-surface">
          {item.cover ? (
            <>
              <img src={thumb(item.cover, 320, 224)} alt="Cover photo" className="size-full object-cover" />
              <span className="absolute top-1.5 left-1.5 rounded-md bg-ink/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">Cover</span>
              <button type="button" aria-label="Remove the cover photo" onClick={() => onChange((x) => ({ ...x, cover: "" }))} className={cn(overlay, "top-1.5 right-1.5 size-6")}>
                <X className="size-3.5" aria-hidden />
              </button>
            </>
          ) : canUpload ? (
            <button type="button" onClick={() => pick("cover")} disabled={Boolean(busy)}
              className="flex size-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-60">
              {busy?.target === "cover" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
              {busy?.target === "cover" ? "Uploading" : "Add cover photo"}
            </button>
          ) : <span className="flex size-full items-center justify-center text-xs text-muted">No cover photo</span>}
        </div>
        {item.photos.map((url, k) => (
          <div key={`${k}-${url}`} className="relative size-28 overflow-hidden rounded-xl border border-line bg-surface">
            <img src={thumb(url, 224, 224)} alt={`Photo ${k + 1}`} className="size-full object-cover" />
            <button type="button" aria-label={`Remove photo ${k + 1}`} onClick={() => onChange((x) => ({ ...x, photos: x.photos.filter((u) => u !== url) }))} className={cn(overlay, "top-1.5 right-1.5 size-6")}>
              <X className="size-3.5" aria-hidden />
            </button>
            <button type="button" onClick={() => onChange((x) => ({ ...x, cover: url, photos: [...(x.cover ? [x.cover] : []), ...x.photos.filter((u) => u !== url)] }))}
              className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-ink/70 px-1.5 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-ink/90">
              <Star className="size-3" aria-hidden /> Make cover
            </button>
          </div>
        ))}
        {canUpload && room > 0 && (
          <button type="button" onClick={() => pick("more")} disabled={Boolean(busy)}
            className="flex size-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line px-2 text-center text-xs font-medium text-muted transition-colors hover:border-ink/25 hover:bg-surface hover:text-ink disabled:opacity-60">
            {busy?.target === "more" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
            {busy?.target === "more" ? `Uploading ${busy.left}` : "Add photos"}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" tabIndex={-1} aria-hidden
        onChange={(ev) => { const files = [...(ev.target.files ?? [])]; ev.target.value = ""; if (files.length) void upload(files); }} />
      {!canUpload && <p className="mt-2 text-xs text-muted">Photo upload is not set up on this site yet.</p>}
      {msg && <p role="alert" className="mt-2 text-xs text-red-600">{msg}</p>}
      {error && <p role="alert" className="mt-2 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
