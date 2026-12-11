"use client";

import { Plus, Trash2, Truck } from "lucide-react";
import { useRef } from "react";
import { RowMenu } from "@/components/admin/list-ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveDriverAction } from "@/modules/crm/actions/drivers";
import { blankPrices, type TripPrices } from "@/modules/crm/vendor-fleet";
import { ActionBar, focusField, FormRow, Panel, SaveStatus } from "../ui";
import { Block, TripPriceFields, type PackagePreset } from "./price-fields";
import { useCrmForm, type Msg } from "./use-crm-form";

type Status = "active" | "maintenance" | "retired";
/** A vehicle the driver usually drives, with what our own driver charges us for it (blank for a vendor's driver). */
export interface DriverVehicle extends TripPrices { key: string; id: string | null; model_id: string; registration_no: string; status: Status }
export interface DriverValue {
  full_name: string; phone: string; license_no: string;
  /** Empty for our own driver. */
  vendor_id: string;
  is_active: boolean; notes: string; vehicles: DriverVehicle[];
}
/** A vehicle already saved, so a typed number plate can be matched to it. */
export interface KnownVehicle { id: string; registration_no: string; model_id: string; status: Status; vendor_id: string | null; driver_id: string | null; driver_name: string | null }
type Model = { id: string; name: string; seats: number };
type Vendor = { id: string; name: string; is_active: boolean };

const STATUS = [{ value: "active", label: "Active" }, { value: "maintenance", label: "In repair" }, { value: "retired", label: "Not used any more" }];
const plateKey = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ");

/**
 * A driver in one form: their details, one card for each vehicle they usually drive (type, number plate, status and,
 * for our own driver, what they charge us for each kind of trip), and their status and notes at the side. One Save
 * for everything, like a vendor.
 */
export function DriverForm({ id, initial, models, vendors, known, canOwnVehicles, packages }: {
  id: string | null; initial: DriverValue; models: Model[]; vendors: Vendor[]; known: KnownVehicle[];
  /** Our own vehicles are the owner's to add and change. */
  canOwnVehicles: boolean;
  /** The website's local packages, offered as quick starting points for local prices. */
  packages: PackagePreset[];
}) {
  const f = useCrmForm(initial, "dr");
  const { v, set, errors: e, fid } = f;
  const fresh = useRef(0);
  const errorKeys = Object.keys(e);
  const owner = v.vendor_id || null;
  const ownerName = (vendorId: string | null) => (vendorId ? vendors.find((x) => x.id === vendorId)?.name ?? "a vendor" : "Our vehicles");
  const locked = !owner && !canOwnVehicles;
  // The owner's vehicles that aren't on a card yet, offered while typing a number plate.
  const offered = locked ? [] : known.filter((k) => (k.vendor_id ?? null) === owner && !v.vehicles.some((c) => c.id === k.id));

  const text = (k: "full_name" | "phone" | "license_no", label: string, opts: { required?: boolean; max: number; inputMode?: "tel"; upper?: boolean }) => (
    <FormRow label={label} htmlFor={fid(k)} required={opts.required} error={e[k]}>
      <Input id={fid(k)} value={v[k]} maxLength={opts.max} inputMode={opts.inputMode} className={opts.upper ? "uppercase" : undefined}
        aria-invalid={e[k] ? true : undefined} onChange={(x) => set({ [k]: opts.upper ? x.target.value.toUpperCase() : x.target.value } as Partial<DriverValue>)} />
    </FormRow>
  );
  const addVehicle = () => {
    const key = `new-${++fresh.current}`;
    const at = v.vehicles.length;
    f.setV((p) => ({ ...p, vehicles: [...p.vehicles, { key, id: null, model_id: "", registration_no: "", status: "active", ...blankPrices() }] }));
    setTimeout(() => focusField(fid(`vehicles.${at}.model_id`)), 50);
  };
  const changeVehicle = (i: number, field: keyof DriverVehicle, patch: Partial<DriverVehicle>) => {
    f.setV((p) => ({ ...p, vehicles: p.vehicles.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
    f.clearErrors((k) => k === `vehicles.${i}.${field}`);
  };
  const changePrices = (i: number, fn: (x: TripPrices) => TripPrices) =>
    f.setV((p) => ({ ...p, vehicles: p.vehicles.map((x, n) => (n === i ? { ...x, ...fn(x) } : x)) }));
  const removeVehicle = (key: string) => {
    f.setV((p) => ({ ...p, vehicles: p.vehicles.filter((x) => x.key !== key) }));
    // Errors point at cards by position, which just moved.
    f.clearErrors((k) => k.startsWith("vehicles."));
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const payload = {
      id, full_name: v.full_name, phone: v.phone, license_no: v.license_no, vendor_id: owner, is_active: v.is_active, notes: v.notes,
      vehicles: v.vehicles.map((x) => ({
        id: x.id, model_id: x.model_id, registration_no: x.registration_no, status: x.status,
        // A vendor's driver goes by the vendor's prices, so theirs are left blank.
        ...(owner ? blankPrices() : { round_trip: x.round_trip, one_way: x.one_way, local: x.local, airport: x.airport }),
      })),
    };
    f.save(() => saveDriverAction(payload), id ? "Driver saved" : "Driver added", (r) => (id ? f.router.refresh() : f.router.replace(`/admin/drivers/${r.id}`)));
  };
  const status: Msg = errorKeys.length ? { ok: false, text: `${errorKeys.length} ${errorKeys.length === 1 ? "field needs" : "fields need"} fixing` } : f.msg;

  return (
    <form noValidate onSubmit={submit} className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Driver details" description="Name, mobile and who they drive for.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {text("full_name", "Name", { required: true, max: 80 })}
              {text("phone", "Mobile", { required: true, max: 20, inputMode: "tel" })}
              {text("license_no", "Driving licence number", { max: 30, upper: true })}
              <FormRow label="Drives for" htmlFor={fid("vendor_id")} error={e.vendor_id} help="Their vehicles belong to the same owner.">
                <Select id={fid("vendor_id")} value={v.vendor_id}
                  onValueChange={(x) => { set({ vendor_id: x }); f.clearErrors((k) => k.startsWith("vehicles.")); }}
                  options={[{ value: "", label: "Us (our own driver)" }, ...vendors.map((x) => ({ value: x.id, label: x.name, hint: x.is_active ? undefined : "Not active" }))]} />
              </FormRow>
            </div>
          </Panel>

          <section aria-labelledby="dr-vehicles-h" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-64">
                <h2 id="dr-vehicles-h" className="text-[15px] font-semibold text-ink">Vehicles</h2>
                <p className="mt-0.5 text-xs text-muted sm:text-sm">
                  The vehicles this driver usually drives{owner ? "" : " and what they charge us for each one"}. When you assign a trip, choosing this
                  driver fills in the vehicle{owner ? "" : " and their price for the trip"}.
                  {locked && " Only the owner can add or change our own vehicles."}
                </p>
              </div>
              {v.vehicles.length > 0 && !locked && <Button type="button" size="sm" variant="outline" onClick={addVehicle}><Plus aria-hidden /> Add vehicle</Button>}
            </div>
            {v.vehicles.length ? v.vehicles.map((item, i) => (
              <VehicleCard key={item.key} item={item} index={i} driverId={id} models={models} known={known} ownerId={owner} ownerName={ownerName} locked={locked}
                errors={e} fid={fid} onChange={(field, patch) => changeVehicle(i, field, patch)} onRemove={() => removeVehicle(item.key)}
                onPrices={(fn) => changePrices(i, fn)} clearErrors={f.clearErrors} packages={packages} />
            )) : (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center">
                <span className="mb-3 grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700"><Truck className="size-5" aria-hidden /></span>
                <p className="text-sm font-semibold text-ink">No vehicle yet</p>
                <p className="mt-1 max-w-sm text-xs text-muted">{locked ? "Only the owner can add our own vehicles." : "Add the vehicle this driver usually drives: its type and number plate."}</p>
                {!locked && <Button type="button" size="sm" className="mt-4" onClick={addVehicle}><Plus aria-hidden /> Add vehicle</Button>}
              </div>
            )}
            {v.vehicles.length > 0 && !locked && <p className="text-xs text-muted">Removing a vehicle here only takes it off this driver. It stays under {ownerName(owner)}.</p>}
            <datalist id="dr-plates">
              {offered.map((k) => {
                const model = models.find((m) => m.id === k.model_id)?.name;
                return <option key={k.id} value={k.registration_no}>{[model, k.driver_name && k.driver_id !== id ? `driven by ${k.driver_name}` : ""].filter(Boolean).join(", ")}</option>;
              })}
            </datalist>
          </section>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Panel title="Status" description="Switch off drivers who no longer work with us.">
            <Switch checked={v.is_active} onCheckedChange={(c) => set({ is_active: c })} label="Active" description="Only active drivers are offered when you assign a trip." />
          </Panel>
          <Panel title="Internal notes" description="Only staff see these.">
            <FormRow label="Notes" htmlFor={fid("notes")} error={e.notes}>
              <Textarea id={fid("notes")} rows={3} value={v.notes} maxLength={2000} onChange={(x) => set({ notes: x.target.value })} />
            </FormRow>
          </Panel>
        </div>
      </div>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">{id ? "Save driver" : "Add driver"}</Button>
        <SaveStatus dirty={f.dirty} msg={status} isNew={!id} />
        {errorKeys.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => focusField(fid(errorKeys[0]!))}>Show</Button>}
      </ActionBar>
    </form>
  );
}

/* ---------- One vehicle ---------- */

function VehicleCard({ item, index: i, driverId, models, known, ownerId, ownerName, locked, errors, fid, onChange, onRemove, onPrices, clearErrors, packages }: {
  item: DriverVehicle; index: number; driverId: string | null; models: Model[]; known: KnownVehicle[]; ownerId: string | null;
  ownerName: (vendorId: string | null) => string; locked: boolean; errors: Record<string, string>; fid: (k: string) => string;
  onChange: (field: keyof DriverVehicle, patch: Partial<DriverVehicle>) => void; onRemove: () => void;
  onPrices: (fn: (x: TripPrices) => TripPrices) => void; clearErrors: (match?: (k: string) => boolean) => void; packages: PackagePreset[];
}) {
  const at = (field: string) => `vehicles.${i}.${field}`;
  const errCount = Object.keys(errors).filter((k) => k.startsWith(at(""))).length;
  const model = models.find((m) => m.id === item.model_id);
  const saved = item.id ? known.find((k) => k.id === item.id) : undefined;
  const match = item.id ? undefined : known.find((k) => plateKey(k.registration_no) === plateKey(item.registration_no));

  // What the number plate means before saving: a vehicle we already have, or one that belongs to someone else.
  let hint: string | undefined;
  let problem: string | undefined;
  if (saved && (saved.vendor_id ?? null) !== ownerId) problem = `Saved under ${ownerName(saved.vendor_id)}. Remove it here, or change Drives for back.`;
  else if (match && (match.vendor_id ?? null) !== ownerId) problem = `Saved under ${ownerName(match.vendor_id)}. This driver's vehicles go under ${ownerName(ownerId)}.`;
  else if (match) hint = match.driver_id && match.driver_id !== driverId && match.driver_name
    ? `Usually driven by ${match.driver_name}. Saving moves it to this driver.`
    : `Already saved under ${ownerName(match.vendor_id)}. Saving links it to this driver.`;
  const plateError = problem ?? errors[at("registration_no")];

  const typePlate = (value: string) => {
    const next = value.toUpperCase();
    const found = item.id ? undefined : known.find((k) => plateKey(k.registration_no) === plateKey(next) && (k.vendor_id ?? null) === ownerId);
    // A vehicle we already have: its card takes the saved type and status.
    onChange("registration_no", found ? { registration_no: next, model_id: found.model_id, status: found.status } : { registration_no: next });
  };
  const sub = [item.registration_no.trim() || "No number plate yet", model && `${model.seats} seats`, item.status !== "active" && STATUS.find((s) => s.value === item.status)?.label]
    .filter(Boolean).join(" · ");

  return (
    <article className={cn("@container overflow-hidden rounded-2xl border bg-white", errCount || problem ? "border-red-300" : "border-line")}>
      <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface text-muted ring-1 ring-line"><Truck className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-ink sm:text-[15px]">{model?.name ?? "New vehicle"}</h3>
          <p className="truncate text-xs text-muted">{sub}</p>
        </div>
        {errCount > 0 && <Badge tone="red" className="shrink-0">{errCount} to fix</Badge>}
        {!locked && (
          <RowMenu label={`More for ${item.registration_no || model?.name || "this vehicle"}`}
            items={[{ label: "Remove from this driver", tone: "danger", icon: <Trash2 />, onSelect: onRemove }]} />
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 border-t border-line px-4 py-4 sm:px-5 sm:py-5 @xl:grid-cols-3">
        <FormRow label="Vehicle type" htmlFor={fid(at("model_id"))} required error={errors[at("model_id")]}>
          <Select id={fid(at("model_id"))} value={item.model_id || undefined} placeholder="Choose the vehicle type" disabled={locked}
            onValueChange={(m) => onChange("model_id", { model_id: m })}
            options={models.map((m) => ({ value: m.id, label: m.name, hint: `${m.seats} seats` }))} />
        </FormRow>
        <FormRow label="Number plate" htmlFor={fid(at("registration_no"))} required error={plateError} help={hint}>
          <Input id={fid(at("registration_no"))} list="dr-plates" value={item.registration_no} maxLength={20} placeholder="KA 01 AB 1234" autoComplete="off"
            disabled={locked} className="uppercase" aria-invalid={plateError ? true : undefined} onChange={(ev) => typePlate(ev.target.value)} />
        </FormRow>
        <FormRow label="Status" htmlFor={fid(at("status"))}>
          <Select id={fid(at("status"))} value={item.status} options={STATUS} disabled={locked} onValueChange={(s) => onChange("status", { status: s as Status })} />
        </FormRow>
      </div>
      <div className="border-t border-line px-4 py-4 sm:px-5 sm:py-5">
        {ownerId ? (
          <p className="text-sm text-muted">Prices for this vehicle come from the vendor, {ownerName(ownerId)}. You set them on the vendor&apos;s screen.</p>
        ) : (
          <Block title="Prices" help="What this driver charges us for this vehicle, before GST. Fill in the trips they do and leave the rest blank. Leave it all blank for a driver on a salary.">
            <TripPriceFields value={item} onChange={onPrices} at={at} errors={errors} fid={fid} clearErrors={clearErrors} packages={packages} />
          </Block>
        )}
      </div>
    </article>
  );
}
