"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { DateTimeField } from "../date-fields";
import { Select } from "@/components/ui/select";
import { saveBookingAction } from "@/modules/crm/actions/bookings";
import { MessageCircle } from "lucide-react";
import { emptyTrip, rupees, serviceOptions, whatsappLink, type ServiceType } from "@/modules/crm/shared";
import { cn } from "@/lib/utils";
import { ActionBar, FormRow, Panel, SaveStatus } from "../ui";
import { TripFields } from "./trip-fields";
import { useTabFlag } from "./record-tabs";
import { useCrmForm } from "./use-crm-form";

export interface BookingFormValue {
  serviceType: ServiceType;
  passengerCount: number | null;
  customerTotal: number | null;
  billingName: string;
  billingCompany: string;
  billingAddress: string;
  billingGstin: string;
  billingState: string;
  billingStateCode: string;
  saveToCustomer: boolean;
  tripDetails: Record<string, string>;
  vendorId: string | null;
  vendorCost: number | null;
  vehicleId: string | null;
  vehicleReg: string;
  driverId: string | null;
  driverName: string;
  driverPhone: string;
  startKm: number | null;
  endKm: number | null;
  startedAt: string;
  endedAt: string;
  internalNotes: string;
}

const NONE = "none";
const numOrNull = (s: string) => (s === "" ? null : Number(s));

/** One supplier choice: our own vehicle, or a vendor with its price for this trip. */
function SupplierCard({ selected, onSelect, title, sub, price, badge, muted }: {
  selected: boolean; onSelect: () => void; title: string; sub: string; price?: string; badge?: "Lowest" | "Highest"; muted?: boolean;
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
      className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition",
        selected ? "border-brand-400 bg-brand-50/60 ring-2 ring-brand-100" : "border-line bg-white hover:border-brand-200",
        muted && !selected && "opacity-75")}>
      <span className={cn("grid size-4 shrink-0 place-items-center rounded-full border", selected ? "border-brand-500" : "border-line")} aria-hidden>
        {selected && <span className="size-2 rounded-full bg-brand-600" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{title}</span>
        <span className="block truncate text-xs text-muted">{sub}</span>
      </span>
      {(price || badge) && (
        <span className="shrink-0 text-right">
          {price && <span className="block text-sm font-semibold tabular-nums">{price}</span>}
          {badge && <span className={cn("mt-0.5 inline-block rounded-full px-2 py-px text-[11px] font-medium", badge === "Lowest" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>{badge}</span>}
        </span>
      )}
    </button>
  );
}

export function BookingForm({ bookingId, initial, can, vehicles, vendors, drivers, websiteFare, vendorPrices = [], share }: {
  bookingId: string;
  initial: BookingFormValue;
  can: { vendors: boolean; finance: boolean; billing: boolean };
  vehicles: { id: string; registration_no: string; status: string; vendor_id: string | null; model: string | null; conflict: string | null; driver_id: string | null }[];
  vendors: { id: string; name: string; phone?: string | null; whatsapp?: string | null }[];
  drivers: { id: string; full_name: string; phone: string; vendor_id: string | null }[];
  websiteFare: number | null;
  /** What each vendor would charge for this trip (vendor roles only). */
  vendorPrices?: { vendorId: string; cost: number | null; reason: string | null }[];
  /** Trip lines for the WhatsApp message to the vendor and the driver. */
  share: { reference: string; lines: string[]; guest: string };
}) {
  const f = useCrmForm(initial, "bk");
  useTabFlag("details", f.dirty);
  const { v, set, errors: e } = f;
  const ownVehicle = !v.vendorId;
  // Vendors from lowest to highest price for this trip; vendors without a rate for it come last.
  const priceOf = new Map(vendorPrices.map((p) => [p.vendorId, p]));
  const supplierList = vendors.map((x) => ({ vendor: x, price: priceOf.get(x.id) }))
    .sort((a, b) => (a.price?.cost ?? Infinity) - (b.price?.cost ?? Infinity) || a.vendor.name.localeCompare(b.vendor.name));
  const priced = supplierList.filter((x) => x.price?.cost != null);
  const lowestId = priced[0]?.vendor.id;
  const highestId = priced.length > 1 ? priced[priced.length - 1]!.vendor.id : undefined;
  const chosenVendor = vendors.find((x) => x.id === v.vendorId);
  const chosenPrice = v.vendorId ? priceOf.get(v.vendorId) : undefined;
  const vendorPhone = chosenVendor?.whatsapp || chosenVendor?.phone || "";
  const pickSupplier = (vendorId: string | null) => {
    if (vendorId === v.vendorId) return;
    const price = vendorId ? priceOf.get(vendorId)?.cost : null;
    set({
      vendorId, vehicleId: null, vehicleReg: "",
      vendorCost: vendorId ? (price ?? v.vendorCost) : null,
      ...(v.driverId ? { driverId: null, driverName: "", driverPhone: "" } : {}),
    });
  };
  const vehicleText = v.vehicleId ? vehicles.find((x) => x.id === v.vehicleId)?.registration_no ?? "" : v.vehicleReg;
  const message = (hello: string) => [
    `${hello}, trip ${share.reference}`,
    ...share.lines,
    vehicleText ? `Vehicle: ${vehicleText}` : "",
    v.driverName ? `Driver: ${v.driverName}${v.driverPhone ? `, ${v.driverPhone}` : ""}` : "",
    `Guest: ${share.guest}`,
  ].filter(Boolean).join("\n");
  // Our own vehicles, or the chosen vendor's saved vehicles. Busy or inactive ones can't be picked.
  const vehicleChoices = vehicles.filter((x) => (v.vendorId ? x.vendor_id === v.vendorId : !x.vendor_id));
  const typing = !v.vehicleId && (!ownVehicle || vehicleChoices.length === 0);
  const driverChoices = drivers.filter((d) => (v.vendorId ? d.vendor_id === v.vendorId : !d.vendor_id));
  const km = v.startKm != null && v.endKm != null && v.endKm >= v.startKm ? v.endKm - v.startKm : null;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const payload: Record<string, unknown> = { bookingId, ...v };
    if (!can.vendors) { delete payload.vendorId; delete payload.vendorCost; }
    f.save(() => saveBookingAction(payload), "Booking saved");
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 sm:space-y-6">
      <Panel title="Price and billing" description="The agreed price includes GST. Invoices use it; leave it empty to use the website fare.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormRow label="Service" htmlFor={f.fid("serviceType")} error={e.serviceType}>
            <Select id={f.fid("serviceType")} value={v.serviceType} onValueChange={(s) => set({ serviceType: s as ServiceType })} options={serviceOptions(v.serviceType)} />
          </FormRow>
          <FormRow label="Passengers" htmlFor={f.fid("passengerCount")} error={e.passengerCount}>
            <Input id={f.fid("passengerCount")} type="number" min={1} max={100} inputMode="numeric" value={v.passengerCount ?? ""} onChange={(x) => set({ passengerCount: numOrNull(x.target.value) })} />
          </FormRow>
          <FormRow label="Agreed price, including GST (₹)" htmlFor={f.fid("customerTotal")} error={e.customerTotal}
            help={websiteFare != null ? `Website fare: ${rupees(websiteFare)}` : "This booking has no website fare. Enter the price you agreed."}>
            <Input id={f.fid("customerTotal")} type="number" min={0} step="any" inputMode="decimal" value={v.customerTotal ?? ""} onChange={(x) => set({ customerTotal: numOrNull(x.target.value) })} />
          </FormRow>
          <FormRow label="Bill to (name on the invoice)" htmlFor={f.fid("billingName")} error={e.billingName} help="Starts as the customer's name. Change it if someone else pays.">
            <Input id={f.fid("billingName")} value={v.billingName} maxLength={120} onChange={(x) => set({ billingName: x.target.value })} />
          </FormRow>
          <FormRow label="Company name (for company bookings)" htmlFor={f.fid("billingCompany")} error={e.billingCompany}>
            <Input id={f.fid("billingCompany")} value={v.billingCompany} maxLength={120} onChange={(x) => set({ billingCompany: x.target.value })} />
          </FormRow>
          {/* No state or state code to fill in: a GSTIN starts with its state code, and anyone else is billed in Karnataka. */}
          <FormRow label="Company GSTIN" htmlFor={f.fid("billingGstin")} error={e.billingGstin} help="Only for companies that want GST credit.">
            <Input id={f.fid("billingGstin")} value={v.billingGstin} maxLength={15} className="uppercase"
              onChange={(x) => { const g = x.target.value.toUpperCase(); set({ billingGstin: g, billingStateCode: /^\d{2}/.test(g) ? g.slice(0, 2) : "" }); }} />
          </FormRow>
          <FormRow label="Billing address" htmlFor={f.fid("billingAddress")} error={e.billingAddress} help="Leave empty to use the pickup address." wide>
            <Textarea id={f.fid("billingAddress")} rows={2} value={v.billingAddress} maxLength={400} onChange={(x) => set({ billingAddress: x.target.value })} />
          </FormRow>
          <div className="md:col-span-2">
            <Checkbox checked={v.saveToCustomer} onCheckedChange={(c) => set({ saveToCustomer: c })} label="Remember these billing details for this customer's next booking" />
          </div>
        </div>
      </Panel>

      <Panel title="Trip details on documents" description="Shown on the invoice and voucher for this type of trip.">
        <TripFields core={false} service={v.serviceType} prefix="bk" errors={Object.fromEntries(Object.entries(e).map(([k, x]) => [k.replace(/^tripDetails\./, "trip.extra."), x]))}
          value={{ ...emptyTrip(), extra: v.tripDetails }} onChange={(t) => set({ tripDetails: t.extra })} airports={[]} packages={[]} />
        {Object.keys(v.tripDetails).length === 0 && v.serviceType === "one_way" && <p className="text-sm text-muted">One-way trips print the pickup, drop and distance from the booking. Nothing to add here.</p>}
      </Panel>

      <Panel title="Vendor, vehicle and driver" description={can.vendors ? "Choose who supplies the vehicle, then the vehicle and the driver. Sales staff never see vendor costs." : "Vehicle and driver details are printed on the customer's voucher."}>
        {can.vendors && (
          <div className="mb-5 space-y-3">
            <p className="text-[13px] font-semibold text-ink/85">1. Who supplies the vehicle?</p>
            <div role="radiogroup" aria-label="Who supplies the vehicle" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <SupplierCard selected={!v.vendorId} onSelect={() => pickSupplier(null)} title="Our own vehicle" sub="From Fleet → Our vehicles" />
              {supplierList.map(({ vendor: x, price }) => (
                <SupplierCard key={x.id} selected={v.vendorId === x.id} onSelect={() => pickSupplier(x.id)} title={x.name}
                  sub={price?.cost != null ? `${vehicles.filter((y) => y.vendor_id === x.id).length} saved vehicles` : price?.reason ?? "No rate for this vehicle and trip"}
                  price={price?.cost != null ? rupees(price.cost) : undefined}
                  badge={x.id === lowestId ? "Lowest" : x.id === highestId ? "Highest" : undefined} muted={price?.cost == null} />
              ))}
            </div>
            {!vendors.length && <p className="text-sm text-muted">No vendors yet. Add them under Accounts → Vendors.</p>}
            {v.vendorId && (
              <FormRow label="Vendor cost for this trip (₹)" htmlFor={f.fid("vendorCost")} error={e.vendorCost}
                help={chosenPrice?.cost != null ? `From their rates: ${rupees(chosenPrice.cost)} before GST. Change it if you agreed a different amount.` : "What we pay the vendor. Extra charges they bill go under Money → Extra charges."}>
                <Input id={f.fid("vendorCost")} type="number" min={0} step="any" inputMode="decimal" className="sm:max-w-xs" value={v.vendorCost ?? ""} onChange={(x) => set({ vendorCost: numOrNull(x.target.value) })} />
              </FormRow>
            )}
          </div>
        )}
        {can.vendors && <p className="mb-3 text-[13px] font-semibold text-ink/85">2. Vehicle and driver</p>}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {vehicleChoices.length > 0 && (
            <FormRow label={ownVehicle ? "Our vehicle" : "Vendor's vehicle"} htmlFor={f.fid("vehicleId")} error={e.vehicleId}
              help={ownVehicle ? "Vehicles busy on an overlapping trip can't be picked." : "From the vendor's page. Busy ones can't be picked."}>
              <Select id={f.fid("vehicleId")} value={v.vehicleId ?? NONE} onValueChange={(x) => {
                const car = vehicleChoices.find((y) => y.id === x);
                // Its usual driver, when no driver is filled in yet.
                const usual = car?.driver_id && !v.driverId && !v.driverName.trim() ? driverChoices.find((d) => d.id === car.driver_id) : undefined;
                set({ vehicleId: car ? car.id : null, vehicleReg: "", ...(usual ? { driverId: usual.id, driverName: usual.full_name, driverPhone: usual.phone } : {}) });
              }}
                options={[{ value: NONE, label: ownVehicle ? "Not chosen yet" : "Not in the list: type the number" }, ...vehicleChoices.map((x) => ({
                  value: x.id, label: x.registration_no, disabled: Boolean(x.conflict) || x.status !== "active",
                  hint: x.conflict ? `Busy: ${x.conflict}` : x.status !== "active" ? x.status : x.model ?? "Available",
                }))]} />
            </FormRow>
          )}
          {typing && (
            <FormRow label={ownVehicle ? "Vehicle number" : "Vendor's vehicle number"} htmlFor={f.fid("vehicleReg")} error={e.vehicleReg}
              help={ownVehicle ? "As on the number plate, e.g. KA 01 AB 1234." : "For a one-off vehicle. Save regular ones on the vendor's page."}>
              <Input id={f.fid("vehicleReg")} value={v.vehicleReg} maxLength={20} className="uppercase" onChange={(x) => set({ vehicleReg: x.target.value.toUpperCase(), vehicleId: null })} />
            </FormRow>
          )}
          <FormRow label="Driver" htmlFor={f.fid("driverId")} error={e.driverId}>
            <Select id={f.fid("driverId")} value={v.driverId ?? NONE} onValueChange={(x) => {
              const d = drivers.find((y) => y.id === x);
              // The vehicle they usually drive, when no vehicle is filled in yet and it is free.
              const car = d && !v.vehicleId && !v.vehicleReg.trim() ? vehicleChoices.find((y) => y.driver_id === d.id && !y.conflict && y.status === "active") : undefined;
              set({ driverId: d ? d.id : null, driverName: d?.full_name ?? "", driverPhone: d?.phone ?? "", ...(car ? { vehicleId: car.id, vehicleReg: "" } : {}) });
            }} options={[{ value: NONE, label: "Type the driver's details" }, ...driverChoices.map((d) => ({ value: d.id, label: d.full_name, hint: d.phone }))]} />
          </FormRow>
          {!v.driverId && (
            <>
              <FormRow label="Driver name" htmlFor={f.fid("driverName")} error={e.driverName}>
                <Input id={f.fid("driverName")} value={v.driverName} maxLength={80} onChange={(x) => set({ driverName: x.target.value })} />
              </FormRow>
              <FormRow label="Driver mobile" htmlFor={f.fid("driverPhone")} error={e.driverPhone}>
                <Input id={f.fid("driverPhone")} value={v.driverPhone} maxLength={20} inputMode="tel" onChange={(x) => set({ driverPhone: x.target.value })} />
              </FormRow>
            </>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <p className="basis-full text-[13px] font-semibold text-ink/85">{can.vendors ? "3. " : ""}Send the trip details on WhatsApp</p>
          {can.vendors && chosenVendor && (
            vendorPhone
              ? <Button asChild variant="success" size="sm" className="max-sm:flex-1"><a href={whatsappLink(vendorPhone, message(`Hi ${chosenVendor.name}`))} target="_blank" rel="noopener"><MessageCircle aria-hidden /> To {chosenVendor.name}</a></Button>
              : <Button variant="outline" size="sm" disabled title="Add the vendor&apos;s WhatsApp number on their page"><MessageCircle aria-hidden /> Vendor has no number</Button>
          )}
          {v.driverPhone
            ? <Button asChild variant="success" size="sm" className="max-sm:flex-1"><a href={whatsappLink(v.driverPhone, message(`Hi ${v.driverName || "there"}`))} target="_blank" rel="noopener"><MessageCircle aria-hidden /> To driver {v.driverName}</a></Button>
            : <Button variant="outline" size="sm" disabled><MessageCircle aria-hidden /> Add the driver&apos;s mobile first</Button>}
          <p className="basis-full text-xs text-muted">The message uses what is on screen: trip, vehicle, driver and the guest&apos;s contact. Save too, so the voucher matches.</p>
        </div>
      </Panel>

      <Panel title="Trip log" description={km != null ? `${km.toLocaleString("en-IN")} km travelled` : "Opening and closing readings from the odometer."}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormRow label="Opening km" htmlFor={f.fid("startKm")} error={e.startKm}>
            <Input id={f.fid("startKm")} type="number" min={0} inputMode="numeric" value={v.startKm ?? ""} onChange={(x) => set({ startKm: numOrNull(x.target.value) })} />
          </FormRow>
          <FormRow label="Closing km" htmlFor={f.fid("endKm")} error={e.endKm}>
            <Input id={f.fid("endKm")} type="number" min={0} inputMode="numeric" value={v.endKm ?? ""} onChange={(x) => set({ endKm: numOrNull(x.target.value) })} />
          </FormRow>
          <FormRow label="Trip started" htmlFor={f.fid("startedAt")} error={e.startedAt}>
            <DateTimeField id={f.fid("startedAt")} title="Trip start time" clearable value={v.startedAt} onChange={(startedAt) => set({ startedAt })} />
          </FormRow>
          <FormRow label="Trip ended" htmlFor={f.fid("endedAt")} error={e.endedAt}>
            <DateTimeField id={f.fid("endedAt")} title="Trip end time" clearable value={v.endedAt} onChange={(endedAt) => set({ endedAt })} />
          </FormRow>
        </div>
      </Panel>

      <Panel title="Internal notes" description="Only your team sees these.">
        <Textarea id={f.fid("internalNotes")} rows={3} value={v.internalNotes} maxLength={5000} aria-label="Internal notes" onChange={(x) => set({ internalNotes: x.target.value })} />
      </Panel>

      <ActionBar>
        <Button type="submit" loading={f.pending} className="max-sm:flex-1">Save changes</Button>
        <SaveStatus dirty={f.dirty} msg={f.msg} />
      </ActionBar>
    </form>
  );
}
