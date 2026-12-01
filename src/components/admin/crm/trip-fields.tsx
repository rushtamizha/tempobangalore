"use client";

import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SERVICE_LABEL, SERVICE_TYPES, TRIP_EXTRA_FIELDS, type CustomerValue, type ServiceType, type TripForm } from "@/modules/crm/shared";
import { FormRow } from "../ui";

export type { CustomerValue };

export type Airport = { code: string; name: string; terminals: string[] };
export type LocalPackage = { label: string; hours: number; km: number };

export const SERVICE_OPTIONS = SERVICE_TYPES.map((s) => ({ value: s, label: SERVICE_LABEL[s] }));

/** Customer contact fields, plus company billing fields when `billing` is set. Error keys are "customer.<field>". */
export function CustomerFields({ value, onChange, errors, prefix, billing = true, lockPhone = false }: {
  value: CustomerValue; onChange: (v: CustomerValue) => void; errors: Record<string, string>; prefix: string; billing?: boolean; lockPhone?: boolean;
}) {
  const set = (patch: Partial<CustomerValue>) => onChange({ ...value, ...patch });
  const err = (k: string) => errors[`customer.${k}`];
  const id = (k: string) => `${prefix}-customer.${k}`;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <FormRow label="Customer name" htmlFor={id("name")} required error={err("name")}>
        <Input id={id("name")} value={value.name} maxLength={120} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
      </FormRow>
      <FormRow label="Mobile number" htmlFor={id("phone")} required error={err("phone")} help={lockPhone ? "The customer is found by this number, so it can't be changed here." : undefined}>
        <Input id={id("phone")} value={value.phone} maxLength={20} inputMode="tel" autoComplete="off" readOnly={lockPhone} onChange={(e) => set({ phone: e.target.value })} />
      </FormRow>
      <FormRow label="Email" htmlFor={id("email")} error={err("email")} help="Invoices and vouchers are emailed here.">
        <Input id={id("email")} type="email" value={value.email} maxLength={120} autoComplete="off" onChange={(e) => set({ email: e.target.value })} />
      </FormRow>
      {billing && (
        <>
          <FormRow label="Company name (for company bookings)" htmlFor={id("company")} error={err("company")}>
            <Input id={id("company")} value={value.company} maxLength={120} onChange={(e) => set({ company: e.target.value })} />
          </FormRow>
          <FormRow label="Company GSTIN" htmlFor={id("gstin")} error={err("gstin")} help="Only for companies that want GST credit.">
            <Input id={id("gstin")} value={value.gstin} maxLength={15} className="uppercase" onChange={(e) => set({ gstin: e.target.value.toUpperCase(), stateCode: e.target.value.length >= 2 && !value.stateCode ? e.target.value.slice(0, 2) : value.stateCode })} />
          </FormRow>
          <FormRow label="Billing address" htmlFor={id("address")} error={err("address")} wide>
            <Textarea id={id("address")} rows={2} value={value.address} maxLength={400} onChange={(e) => set({ address: e.target.value })} />
          </FormRow>
          <FormRow label="State" htmlFor={id("state")} error={err("state")}>
            <Input id={id("state")} value={value.state} maxLength={40} placeholder="Karnataka" onChange={(e) => set({ state: e.target.value })} />
          </FormRow>
          <FormRow label="State code" htmlFor={id("stateCode")} error={err("stateCode")} help="Two digits. Karnataka is 29.">
            <Input id={id("stateCode")} value={value.stateCode} maxLength={2} inputMode="numeric" onChange={(e) => set({ stateCode: e.target.value.replace(/\D/g, "") })} />
          </FormRow>
        </>
      )}
    </div>
  );
}

/** Trip fields that change with the service type. Error keys are "trip.<field>" and "trip.extra.<key>". */
export function TripFields({ service, value, onChange, errors, prefix, airports, packages, core = true }: {
  service: ServiceType; value: TripForm; onChange: (v: TripForm) => void; errors: Record<string, string>; prefix: string;
  airports: Airport[]; packages: LocalPackage[];
  /** false on the booking screen, where the core trip (places and dates) comes from the booking itself. */
  core?: boolean;
}) {
  const set = (patch: Partial<TripForm>) => onChange({ ...value, ...patch });
  const setExtra = (k: string, x: string) => onChange({ ...value, extra: { ...value.extra, [k]: x } });
  const err = (k: string) => errors[`trip.${k}`];
  const id = (k: string) => `${prefix}-trip.${k}`;
  const airport = airports.find((a) => a.code === value.airport);
  const showDestination = service === "round_trip" || service === "one_way" || service === "custom";
  const showEnd = service === "round_trip" || service === "package" || service === "custom";
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {core && service === "airport" && (
        <>
          <FormRow label="Transfer" htmlFor={id("direction")}>
            <Select id={id("direction")} value={value.direction} onValueChange={(d) => set({ direction: d as TripForm["direction"] })}
              options={[{ value: "pickup", label: "Pickup from the airport" }, { value: "drop", label: "Drop at the airport" }]} />
          </FormRow>
          <FormRow label="Airport" htmlFor={id("airport")} error={err("airport")}>
            <Select id={id("airport")} value={value.airport} onValueChange={(a) => set({ airport: a, terminal: airports.find((x) => x.code === a)?.terminals[0] ?? "" })}
              options={airports.length ? airports.map((a) => ({ value: a.code, label: a.name })) : [{ value: value.airport || "BLR", label: value.airport || "BLR" }]} />
          </FormRow>
          <FormRow label="Terminal" htmlFor={id("terminal")} error={err("terminal")}>
            {airport?.terminals.length
              ? <Select id={id("terminal")} value={value.terminal} onValueChange={(t) => set({ terminal: t })} options={airport.terminals.map((t) => ({ value: t, label: t }))} />
              : <Input id={id("terminal")} value={value.terminal} maxLength={40} onChange={(e) => set({ terminal: e.target.value })} />}
          </FormRow>
        </>
      )}
      {core && (
        <FormRow label={service === "airport" ? (value.direction === "pickup" ? "Drop location in the city" : "Pickup location in the city") : service === "local" ? "Reporting location" : "Pickup location"} htmlFor={id("pickup")} required error={err("pickup")}>
          <Input id={id("pickup")} value={value.pickup} maxLength={300} onChange={(e) => set({ pickup: e.target.value })} />
        </FormRow>
      )}
      {core && showDestination && (
        <FormRow label={service === "custom" ? "Destination (if any)" : "Destination"} htmlFor={id("destination")} error={err("destination")}>
          <Input id={id("destination")} value={value.destination} maxLength={300} onChange={(e) => set({ destination: e.target.value })} />
        </FormRow>
      )}
      {core && service === "local" && (
        <FormRow label="Package" htmlFor={id("packageKey")} error={err("packageKey")}>
          <Select id={id("packageKey")} value={value.packageKey} onValueChange={(k) => set({ packageKey: k })}
            options={(packages.length ? packages : [{ label: "8 hrs / 80 km", hours: 8, km: 80 }]).map((p) => ({ value: `${p.hours}-${p.km}`, label: p.label }))} />
        </FormRow>
      )}
      {core && (
        <FormRow label={service === "airport" && value.direction === "pickup" ? "Pickup date and time (flight arrival)" : service === "local" ? "Reporting date and time" : "Start date and time"} htmlFor={id("startAt")} required error={err("startAt")}>
          <Input id={id("startAt")} type="datetime-local" value={value.startAt} onChange={(e) => set({ startAt: e.target.value })} />
        </FormRow>
      )}
      {core && showEnd && (
        <FormRow label={service === "round_trip" ? "Return date and time" : "End date and time"} htmlFor={id("endAt")} error={err("endAt")}>
          <Input id={id("endAt")} type="datetime-local" value={value.endAt} min={value.startAt || undefined} onChange={(e) => set({ endAt: e.target.value })} />
        </FormRow>
      )}
      {core && (
        <FormRow label="Passengers" htmlFor={id("passengers")} error={err("passengers")}>
          <Input id={id("passengers")} type="number" min={1} max={100} inputMode="numeric" value={value.passengers ?? ""} onChange={(e) => set({ passengers: e.target.value ? Number(e.target.value) : null })} />
        </FormRow>
      )}
      {TRIP_EXTRA_FIELDS[service].map((f) => (
        <FormRow key={f.key} label={f.label} htmlFor={id(`extra.${f.key}`)} error={err(`extra.${f.key}`)} wide={f.type === "textarea"}>
          {f.type === "textarea"
            ? <Textarea id={id(`extra.${f.key}`)} rows={2} value={value.extra[f.key] ?? ""} maxLength={600} onChange={(e) => setExtra(f.key, e.target.value)} />
            : <Input id={id(`extra.${f.key}`)} value={value.extra[f.key] ?? ""} maxLength={200} placeholder={f.placeholder} inputMode={f.type === "number" ? "numeric" : undefined} onChange={(e) => setExtra(f.key, e.target.value)} />}
        </FormRow>
      ))}
    </div>
  );
}
