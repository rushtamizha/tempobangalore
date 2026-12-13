"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { BadgeIndianRupee, Car, CheckCircle2, Download, FileText, Flag, MessageCircle, Play, Plus, Printer, QrCode, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { BRAND_BYLINE } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { shareLinkAction } from "@/modules/crm/actions/documents";
import { recordDriverPaymentAction } from "@/modules/crm/actions/drivers";
import { assignTripAction, completeTripAction, flowInvoiceAction, startTripAction } from "@/modules/crm/actions/flow";
import { markSettledAction, recordPaymentAction, recordVendorPaymentAction } from "@/modules/crm/actions/money";
import { PAYMENT_MODES, crewMessage, isoToIst, rupees, todayIST, whatsappLink, type CrewTrip } from "@/modules/crm/shared";
import { FormRow } from "../ui";
import { DateField, DateTimeField } from "../date-fields";
import { ShareButtons, type Shared } from "./quick-quotation";
import { useCrmAction } from "./use-crm-form";

/*
 * The booking's blue next-step button after the quotation: one step at a time, always in the same place. Each step
 * is a short dialog that ends on a "done" panel with whatever goes to the customer, the way Create quotation does.
 * The page works out the step and always renders this button, even with no step left, and the dialog keeps the step
 * it opened with. So the page refreshing behind an open dialog never closes its "done" panel.
 */

export interface Assignment {
  vendorId: string | null;
  vendorCost: number | null;
  vehicleId: string | null;
  vehicleReg: string;
  driverId: string | null;
  driverName: string;
  driverPhone: string;
}

export type FlowStep =
  | { key: "advance"; total: number }
  | { key: "advance_invoice" }
  | { key: "assign"; current: Assignment }
  | { key: "start"; startKm: number | null }
  /** local: a local rental bills hours over its package as extra hours; other trips bill waiting hours. */
  | { key: "complete"; startKm: number | null; extraKmRate: number | null; extraHourRate: number | null; hasVendor: boolean; local: boolean }
  | { key: "final_invoice" }
  | { key: "balance"; due: number }
  | { key: "pay_vendor"; vendorId: string; vendorName: string; owed: number; paid: number }
  /** owed: the driver's price for this trip from their saved prices, when they have one. */
  | { key: "pay_driver"; driverId: string; driverName: string; owed: number | null }
  | { key: "close"; profit: number | null; revenue: number | null; costs: number | null };

export interface FlowContext {
  bookingId: string;
  reference: string;
  customer: { name: string; phone: string };
  siteName: string;
  /** The business UPI ID and account name from Billing details (empty when none is saved). */
  upi: { id: string; name: string };
  canVendors: boolean;
  vehicles: { id: string; registration_no: string; vendor_id: string | null; conflict: string | null; driver_id: string | null }[];
  drivers: { id: string; full_name: string; phone: string; vendor_id: string | null }[];
  vendors: { id: string; name: string; phone?: string | null; whatsapp?: string | null }[];
  /** The trip lines for the driver's and the vendor's WhatsApp message (no prices). */
  trip: CrewTrip;
  vendorPrices: { vendorId: string; cost: number | null }[];
  /** What each of our own drivers charges for this trip with each of their vehicles (Drivers → their prices). */
  driverPrices: { driverId: string; vehicleId: string; cost: number | null }[];
}

/** The trip on WhatsApp for the driver or the vendor. An empty phone means their number isn't saved. */
export type CrewSend = { who: "driver" | "vendor"; name: string; phone: string; message: string };
type Done = { title: string; text?: string; share?: Shared; crew?: CrewSend[] };

const META: Record<FlowStep["key"], { label: string; icon: typeof QrCode; title: string; description: string; wide?: boolean }> = {
  advance: { label: "Collect advance", icon: QrCode, wide: true, title: "Collect the advance", description: "Show the customer a UPI QR code for the advance, then record what they paid." },
  advance_invoice: { label: "Send invoice", icon: FileText, title: "Send the advance invoice", description: "Issues the invoice for the advance you received. A booking that is still a request gets confirmed too." },
  assign: { label: "Assign vehicle", icon: Car, wide: true, title: "Assign vehicle and driver", description: "Choose our own vehicle and driver, or a vendor's. Then send the customer the vehicle number and the driver's name and mobile." },
  start: { label: "Start trip", icon: Play, title: "Start the trip", description: "Records the start time and the opening km. Then send the customer the trip details." },
  complete: { label: "Complete trip", icon: Flag, wide: true, title: "Complete the trip", description: "Enter the closing km, extra km, waiting time and the trip's expenses. Billed ones go on the final invoice." },
  final_invoice: { label: "Send final invoice", icon: FileText, title: "Send the final invoice", description: "Issues the final invoice for the agreed price and the billed extras, less any advance invoice." },
  balance: { label: "Collect balance", icon: QrCode, wide: true, title: "Collect the balance", description: "Show the customer a UPI QR code for the balance, then record what they paid." },
  pay_vendor: { label: "Pay vendor", icon: BadgeIndianRupee, title: "Pay the vendor", description: "Record what you paid the vendor for this trip." },
  pay_driver: { label: "Pay driver", icon: BadgeIndianRupee, title: "Pay the driver", description: "Record what you paid our driver for this trip. Skip it for a driver on a salary." },
  close: { label: "Close booking", icon: CheckCircle2, title: "Close the booking", description: "Everything is paid in and out. Closing marks the booking settled." },
};

/** Now in IST, rounded down to the 15-minute slot the time picker offers. */
const nowLocal = () => { const v = isoToIst(new Date().toISOString()); const m = Number(v.slice(14, 16)); return `${v.slice(0, 14)}${String(m - (m % 15)).padStart(2, "0")}`; };
const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
const kmOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

/** The next-step button and its dialog. `secondary` draws it plain, for a step that can wait beside the main one. */
export function BookingFlow({ step, ctx, secondary = false }: { step: FlowStep | null; ctx: FlowContext; secondary?: boolean }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<FlowStep | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const { router } = useCrmAction();
  const shown = open && active ? active : step;
  if (!shown) return null;
  const meta = META[shown.key];
  const TriggerIcon = step ? META[step.key].icon : null;
  const onOpenChange = (o: boolean) => {
    if (o && step) { setActive(step); setDone(null); }
    setOpen(o);
    if (!o && done) router.refresh();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {step && TriggerIcon && (
        <DialogTrigger asChild>
          <Button size="sm" variant={secondary ? "outline" : "primary"} className={cn("h-10 max-sm:flex-1", secondary && "bg-white")}>
            <TriggerIcon aria-hidden /> {META[step.key].label}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent title={done ? done.title : meta.title} description={done ? done.text : meta.description}
        className={meta.wide && !done ? "dialog-anim sm:max-w-2xl" : "dialog-anim sm:max-w-lg"}>
        {done ? (
          <div className="space-y-4">
            {done.crew?.length ? <CrewButtons crew={done.crew} /> : null}
            {done.share && (done.crew?.length
              ? <div className="space-y-2"><p className="text-[13px] font-semibold text-ink/85">Vehicle and driver for the customer</p><ShareButtons s={done.share} /></div>
              : <ShareButtons s={done.share} />)}
            <div className="flex justify-end"><DialogClose asChild><Button variant={done.share || done.crew?.length ? "ghost" : "primary"}>Done</Button></DialogClose></div>
          </div>
        ) : open && active ? <StepForm step={active} ctx={ctx} onDone={setDone} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** After assigning: one WhatsApp button each for the driver and the vendor, with the trip and the guest's contact. */
export function CrewButtons({ crew }: { crew: CrewSend[] }) {
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-semibold text-ink/85">Trip details for the {crew.length > 1 ? "driver and the vendor" : "driver"}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {crew.map((c) => c.phone ? (
          <Button key={c.who} asChild variant="success">
            {/* A long vendor name is cut short in two columns; the tooltip shows it whole. */}
            <a href={whatsappLink(c.phone, c.message)} target="_blank" rel="noopener" title={c.who === "driver" ? `To driver ${c.name}` : `To ${c.name}`}>
              <MessageCircle aria-hidden /> <span className="truncate">{c.who === "driver" ? `To driver ${c.name}` : `To ${c.name}`}</span>
            </a>
          </Button>
        ) : (
          <Button key={c.who} variant="outline" disabled title="Add their WhatsApp number on their page"><MessageCircle aria-hidden /> <span className="truncate">{c.name} has no number</span></Button>
        ))}
      </div>
      <p className="text-xs text-muted">Pickup, route, vehicle and the guest&apos;s contact, without prices.</p>
    </div>
  );
}

function StepForm({ step, ctx, onDone }: { step: FlowStep; ctx: FlowContext; onDone: (d: Done) => void }) {
  switch (step.key) {
    case "advance": return <CollectPayment kind="advance" ctx={ctx} total={step.total} onDone={onDone} />;
    case "balance": return <CollectPayment kind="balance" ctx={ctx} total={step.due} onDone={onDone} />;
    case "advance_invoice": return <SendInvoice purpose="advance" ctx={ctx} onDone={onDone} />;
    case "final_invoice": return <SendInvoice purpose="final" ctx={ctx} onDone={onDone} />;
    case "assign": return <AssignVehicle ctx={ctx} current={step.current} onDone={onDone} />;
    case "start": return <StartTrip ctx={ctx} startKm={step.startKm} onDone={onDone} />;
    case "complete": return <CompleteTrip ctx={ctx} step={step} onDone={onDone} />;
    case "pay_vendor": return <PayPartner ctx={ctx} who="vendor" id={step.vendorId} name={step.vendorName} owed={step.owed} paid={step.paid} onDone={onDone} />;
    case "pay_driver": return <PayPartner ctx={ctx} who="driver" id={step.driverId} name={step.driverName} owed={step.owed} paid={0} onDone={onDone} />;
    case "close": return <CloseBooking ctx={ctx} step={step} onDone={onDone} />;
  }
}

function Actions({ pending, label, onClick, disabled, error }: { pending: boolean; label: string; onClick: () => void; disabled?: boolean; error?: string | null }) {
  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
        <Button loading={pending} disabled={disabled} onClick={onClick}>{label}</Button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- payments with a UPI QR code

/** UPI IDs typed here other than the one in Billing details. This device offers them again; they never reach the server. */
const UPI_KEY = "tib:upi-ids";
function savedUpis(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(UPI_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}
function rememberUpi(upi: string) {
  try { localStorage.setItem(UPI_KEY, JSON.stringify([upi, ...savedUpis().filter((x) => x !== upi)].slice(0, 4))); } catch { /* storage blocked */ }
}
const validUpi = (s: string) => /^[\w.-]{2,}@[\w.-]{2,}$/.test(s.trim());

function upiLink(upi: string, name: string, amount: number, note: string) {
  const q = new URLSearchParams({ pa: upi.trim(), pn: name.trim(), am: amount.toFixed(2), cu: "INR", tn: note });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

/** A printable page with the QR code. The browser's print dialog saves it as a PDF to attach in WhatsApp. */
function printRequest(o: { qr: string; amount: number; upi: string; name: string; ctx: FlowContext; label: string }) {
  const w = window.open("", "_blank", "width=480,height=720");
  if (!w) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.label)} ${esc(o.ctx.reference)}</title>
<style>body{font-family:system-ui,sans-serif;color:#0b1220;margin:32px;text-align:center}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0;color:#475569}.by{font-size:13px;margin:0 0 14px}
.amt{font-size:32px;font-weight:800;color:#0b1220;margin:16px 0}img{width:280px;height:280px;margin:8px auto;display:block}.box{border:1px solid #e2e8f0;border-radius:16px;padding:24px;max-width:380px;margin:0 auto}</style></head>
<body><div class="box"><h1>${esc(o.ctx.siteName)}</h1><p class="by">${esc(BRAND_BYLINE)}</p><p>${esc(o.label)} for booking ${esc(o.ctx.reference)}</p><p>${esc(o.ctx.customer.name)}</p>
<div class="amt">₹${o.amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</div><img src="${o.qr}" alt="UPI QR code"/>
<p>Scan with any UPI app: GPay, PhonePe, Paytm or BHIM</p><p><strong>${esc(o.upi)}</strong> · ${esc(o.name)}</p></div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
  w.document.close();
}

function CollectPayment({ kind, ctx, total, onDone }: { kind: "advance" | "balance"; ctx: FlowContext; total: number; onDone: (d: Done) => void }) {
  const label = kind === "advance" ? "Advance" : "Balance";
  const word = label.toLowerCase();
  const [saved] = useState(savedUpis);
  const [upi, setUpi] = useState(() => ctx.upi.id || saved[0] || "");
  const [name, setName] = useState(ctx.upi.name || ctx.siteName);
  const [amount, setAmount] = useState(kind === "balance" && total > 0 ? String(Math.round(total * 100) / 100) : "");
  const [qr, setQr] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [received, setReceived] = useState("");
  const [mode, setMode] = useState("upi");
  const [paidOn, setPaidOn] = useState(todayIST);
  const [reference, setReference] = useState("");
  const act = useCrmAction();
  const amt = num(amount);
  const choices = [...new Set([ctx.upi.id, ...saved].filter(Boolean))];
  const chips = kind === "advance" && total > 0 ? [[0.25, "25%"], [0.5, "50%"], [1, "Full"]] as const : [];
  const link = validUpi(upi) && amt > 0 ? upiLink(upi, name || ctx.siteName, amt, `${ctx.reference} ${word}`) : "";
  const message = [
    `Hi ${ctx.customer.name}, please pay the ${word} of ${rupees(amt)} for booking ${ctx.reference} in any UPI app.`,
    `UPI ID: ${upi.trim()}`,
    `Name: ${name.trim() || ctx.siteName}`,
  ].join("\n");
  const changeAmount = (v: string) => { setAmount(v); setQr(null); };

  const makeQr = async () => {
    setQrError(null);
    if (amt <= 0) { setQrError(`Enter the ${word} to collect.`); return; }
    if (!validUpi(upi)) { setQrError("Enter the UPI ID, for example name@okhdfcbank."); return; }
    if (upi.trim() !== ctx.upi.id) rememberUpi(upi.trim());
    setQr(await QRCode.toDataURL(link, { width: 560, margin: 1 }));
    if (!received) setReceived(String(amt));
  };
  const shareQr = async () => {
    if (!qr) return;
    const file = new File([await (await fetch(qr)).blob()], `${ctx.reference}-${word}-qr.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: message }).catch(() => {});
    else { const a = document.createElement("a"); a.href = qr; a.download = file.name; a.click(); }
  };
  const save = () => act.run(async () => {
    const r = await recordPaymentAction({ bookingId: ctx.bookingId, kind, amount: num(received), paidOn, mode, reference, notes: "" });
    if (!r.ok) return r;
    const receipt = r.id ? await shareLinkAction({ type: "receipt", id: r.id }) : null;
    onDone({
      title: `${rupees(num(received))} received`,
      text: kind === "advance" ? "Send the customer the receipt. The advance invoice is the next step." : "Send the customer the receipt.",
      share: receipt?.ok && receipt.data ? { number: "", total: num(received), ...receipt.data } : undefined,
    });
    return r;
  }, "Payment saved", () => {});

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-ink">1. Ask for the {word}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormRow label={`${label} to collect (₹)`} htmlFor="fl-amount" help={total > 0 ? `${kind === "advance" ? "Trip total" : "Still to collect"}: ${rupees(total)}` : undefined}>
            <Input id="fl-amount" type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => changeAmount(e.target.value)} />
            {chips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {chips.map(([f, l]) => (
                  <button key={l} type="button" onClick={() => changeAmount(String(f === 1 ? total : Math.round((total * f) / 100) * 100))}
                    className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs text-ink/80 hover:border-ink/20 hover:bg-surface">{l}</button>
                ))}
              </div>
            )}
          </FormRow>
          <FormRow label="UPI ID to pay" htmlFor="fl-upi"
            help={ctx.upi.id ? "Filled in from Settings, Billing details. Type another UPI ID to use it for this payment." : "Save the business UPI ID in Settings, Billing details, and it fills in here."}>
            <Input id="fl-upi" value={upi} placeholder="name@okhdfcbank" autoComplete="off" autoCapitalize="none" spellCheck={false}
              onChange={(e) => { setUpi(e.target.value); setQr(null); }} />
            {choices.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {choices.map((s) => (
                  <button key={s} type="button" onClick={() => { setUpi(s); setQr(null); }}
                    className={cn("rounded-lg border px-2.5 py-1 text-xs", s === upi.trim() ? "border-brand-300 bg-brand-50 text-brand-800" : "border-line bg-white text-ink/80 hover:bg-surface")}>{s}</button>
                ))}
              </div>
            )}
          </FormRow>
          <FormRow label="Name the customer sees" htmlFor="fl-name">
            <Input id="fl-name" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setQr(null); }} />
          </FormRow>
        </div>
        {qrError && <p className="text-sm text-red-600" role="alert">{qrError}</p>}
        {!qr ? (
          <Button type="button" variant="outline" onClick={makeQr}><QrCode aria-hidden /> Show QR code</Button>
        ) : (
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface/40 p-4 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL */}
            <img src={qr} alt={`UPI QR code for ${rupees(amt)}`} className="mx-auto size-44 rounded-xl bg-white p-2 ring-1 ring-line sm:mx-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm text-ink"><span className="font-semibold">{rupees(amt)}</span> to <span className="font-medium [overflow-wrap:anywhere]">{upi.trim()}</span></p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button type="button" variant="success" size="sm" onClick={shareQr}><Share2 aria-hidden /> Share QR</Button>
                <Button asChild variant="outline" size="sm"><a href={whatsappLink(ctx.customer.phone, message)} target="_blank" rel="noopener"><MessageCircle aria-hidden /> WhatsApp text</a></Button>
                <Button type="button" variant="outline" size="sm" onClick={() => printRequest({ qr, amount: amt, upi: upi.trim(), name: name.trim(), ctx, label: `${label} payment` })}><Printer aria-hidden /> PDF</Button>
                <Button asChild variant="outline" size="sm"><a href={qr} download={`${ctx.reference}-${word}-qr.png`}><Download aria-hidden /> Save image</a></Button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-ink">2. Record the payment</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormRow label="Amount received (₹)" htmlFor="fl-received" help="What came in, even if it differs from what you asked for.">
            <Input id="fl-received" type="number" min={0} step="any" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />
          </FormRow>
          <FormRow label="Paid by" htmlFor="fl-mode">
            <Select id="fl-mode" value={mode} onValueChange={setMode} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} />
          </FormRow>
          <FormRow label="Date" htmlFor="fl-date">
            <DateField id="fl-date" value={paidOn} max={todayIST()} onChange={setPaidOn} />
          </FormRow>
          <FormRow label="UPI or bank reference (optional)" htmlFor="fl-ref">
            <Input id="fl-ref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
          </FormRow>
        </div>
      </section>
      <Actions pending={act.pending} label="Save payment" disabled={num(received) <= 0} onClick={save} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

// ---------------------------------------------------------------- invoices

function SendInvoice({ purpose, ctx, onDone }: { purpose: "advance" | "final"; ctx: FlowContext; onDone: (d: Done) => void }) {
  const act = useCrmAction();
  const send = () => act.run(async () => {
    const r = await flowInvoiceAction({ bookingId: ctx.bookingId, purpose });
    if (r.ok && r.data) {
      onDone({
        title: `Invoice ${r.data.number} is issued`,
        text: `${rupees(r.data.total ?? 0)}. Send it to the customer${purpose === "advance" ? " with the booking voucher" : ""}.`,
        share: r.data,
      });
    }
    return r;
  }, "Invoice issued", () => {});
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-surface/70 px-3.5 py-3 text-sm text-ink/85">
        {purpose === "advance"
          ? "The invoice covers the advance you recorded. It gets the next invoice number and can't be changed after that."
          : "The invoice covers the agreed price and the extras billed on the trip, less any advance invoice. It gets the next invoice number and can't be changed after that."}
      </p>
      <Actions pending={act.pending} label={purpose === "advance" ? "Issue advance invoice" : "Issue final invoice"} onClick={send} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

// ---------------------------------------------------------------- vehicle and driver

const NEW = "new";

function AssignVehicle({ ctx, current, onDone }: { ctx: FlowContext; current: Assignment; onDone: (d: Done) => void }) {
  const [supplier, setSupplier] = useState<"own" | "vendor">(ctx.canVendors && current.vendorId ? "vendor" : "own");
  const [vendorId, setVendorId] = useState(current.vendorId ?? "");
  const [vendorCost, setVendorCost] = useState(current.vendorCost != null ? String(current.vendorCost) : "");
  const [vehicleId, setVehicleId] = useState(current.vehicleId ?? "");
  const [vehicleReg, setVehicleReg] = useState(current.vehicleReg);
  const [driverId, setDriverId] = useState(current.driverId ?? "");
  const [driverName, setDriverName] = useState(current.driverId ? "" : current.driverName);
  const [driverPhone, setDriverPhone] = useState(current.driverId ? "" : current.driverPhone);
  const [vehicleByHand, setVehicleByHand] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const act = useCrmAction();
  const own = supplier === "own";
  const vehicles = ctx.vehicles.filter((v) => (own ? !v.vendor_id : v.vendor_id === vendorId));
  const drivers = ctx.drivers.filter((d) => (own ? !d.vendor_id : d.vendor_id === vendorId));
  const pickedVehicle = vehicles.some((v) => v.id === vehicleId) ? vehicleId : "";
  const pickedDriver = drivers.some((d) => d.id === driverId) ? driverId : "";
  // Choosing a driver fills in the vehicle they usually drive (Drivers → their vehicles), unless a vehicle was picked
  // here by hand. Choosing a vehicle fills in its usual driver when no driver is chosen yet.
  const vehiclesOf = (id: string) => vehicles.filter((v) => v.driver_id === id);
  const usualDriver = (id: string | null) => (id ? ctx.drivers.find((d) => d.id === id)?.full_name : undefined);
  const pickDriver = (id: string) => {
    setDriverId(id);
    const theirs = vehiclesOf(id);
    const car = theirs.find((v) => !v.conflict) ?? theirs[0];
    if (car && !vehicleByHand) setVehicleId(car.id);
  };
  const pickVehicle = (id: string) => {
    setVehicleId(id); setVehicleByHand(true);
    const usual = vehicles.find((v) => v.id === id)?.driver_id;
    if (usual && !pickedDriver && drivers.some((d) => d.id === usual)) setDriverId(usual);
  };
  // Our own driver's price for this trip with the chosen vehicle, from the prices on their screen.
  const driverPrice = own && pickedDriver && pickedVehicle ? ctx.driverPrices.find((p) => p.driverId === pickedDriver && p.vehicleId === pickedVehicle)?.cost ?? null : null;
  const pickVendor = (id: string) => {
    setVendorId(id); setVehicleId(""); setDriverId(""); setVehicleByHand(false);
    const price = ctx.vendorPrices.find((p) => p.vendorId === id)?.cost;
    if (price != null) setVendorCost(String(price));
  };
  const save = () => act.run(async () => {
    const r = await assignTripAction({
      bookingId: ctx.bookingId, supplier, vendorId: own ? null : vendorId || null, vendorCost: own || vendorCost.trim() === "" ? null : num(vendorCost),
      vehicleId: pickedVehicle || null, vehicleReg: pickedVehicle ? "" : vehicleReg,
      driverId: pickedDriver || null, driverName: pickedDriver ? "" : driverName, driverPhone: pickedDriver ? "" : driverPhone,
    });
    if (!r.ok) setErrors(r.fieldErrors ?? {});
    else {
      // The trip for the driver and, on a vendor's vehicle, the vendor: what was just saved, as the Details tab sends it.
      const driver = pickedDriver ? ctx.drivers.find((d) => d.id === pickedDriver) : undefined;
      const name = driver?.full_name ?? driverName.trim();
      const phone = driver?.phone ?? driverPhone.trim();
      const vehicle = pickedVehicle ? ctx.vehicles.find((x) => x.id === pickedVehicle)?.registration_no : vehicleReg.trim();
      const vendor = own ? undefined : ctx.vendors.find((x) => x.id === vendorId);
      const line = { vehicle, driverName: name, driverPhone: phone };
      const crew: CrewSend[] = [
        { who: "driver", name, phone, message: crewMessage(`Hi ${name}`, ctx.trip, line) },
        ...(vendor ? [{ who: "vendor" as const, name: vendor.name, phone: vendor.whatsapp || vendor.phone || "", message: crewMessage(`Hi ${vendor.name}`, ctx.trip, line) }] : []),
      ];
      onDone({
        title: "Vehicle and driver assigned",
        text: `Send ${vendor ? "the driver and the vendor" : "the driver"} the trip details${r.data ? ", and the customer the vehicle and driver" : ""}.`,
        share: r.data, crew,
      });
    }
    return r;
  }, "Assigned", () => {});

  return (
    <div className="space-y-4">
      {ctx.canVendors && (
        <div role="group" aria-label="Who supplies the vehicle" className="inline-flex rounded-xl bg-surface p-1">
          {([["own", "Our vehicle"], ["vendor", "Vendor's vehicle"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={supplier === k} onClick={() => { setSupplier(k); setVehicleId(""); setDriverId(""); setVehicleByHand(false); setErrors({}); }}
              className={cn("rounded-lg px-4 py-2 text-sm font-semibold", supplier === k ? "bg-white text-brand-600 ring-1 ring-line" : "text-muted hover:text-ink")}>{l}</button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {!own && (
          <>
            <FormRow label="Vendor" htmlFor="fl-vendor" error={errors.vendorId} required>
              <Select id="fl-vendor" value={vendorId} onValueChange={pickVendor} options={[{ value: "", label: "Choose the vendor" }, ...ctx.vendors.map((v) => ({ value: v.id, label: v.name }))]} />
            </FormRow>
            <FormRow label="Vendor's price for this trip (₹)" htmlFor="fl-vcost" help="What we pay them. Filled in from their saved rates when there is one.">
              <Input id="fl-vcost" type="number" min={0} step="any" inputMode="decimal" value={vendorCost} onChange={(e) => setVendorCost(e.target.value)} />
            </FormRow>
          </>
        )}
        <FormRow label="Vehicle" htmlFor="fl-vehicle" error={errors.vehicleId} required>
          <Select id="fl-vehicle" value={pickedVehicle || NEW} onValueChange={pickVehicle}
            options={[...vehicles.map((v) => {
              const usual = usualDriver(v.driver_id);
              return { value: v.id, label: v.registration_no, hint: v.conflict ? `Busy on ${v.conflict}` : usual ? `Usually driven by ${usual}` : undefined };
            }), { value: NEW, label: "Type the number plate" }]} />
        </FormRow>
        {!pickedVehicle && (
          <FormRow label="Number plate" htmlFor="fl-reg" error={errors.vehicleReg} required>
            <Input id="fl-reg" value={vehicleReg} maxLength={20} className="uppercase" placeholder="KA 01 AB 1234" onChange={(e) => setVehicleReg(e.target.value)} />
          </FormRow>
        )}
        <FormRow label="Driver" htmlFor="fl-driver" error={errors.driverId} required>
          <Select id="fl-driver" value={pickedDriver || NEW} onValueChange={pickDriver}
            options={[...drivers.map((d) => ({ value: d.id, label: d.full_name, hint: [d.phone, vehiclesOf(d.id)[0]?.registration_no].filter(Boolean).join(" · ") })), { value: NEW, label: own ? "Add a new driver" : "Type the driver's details" }]} />
        </FormRow>
        {driverPrice != null && (
          <p className="text-sm text-muted sm:col-span-2">
            {drivers.find((d) => d.id === pickedDriver)?.full_name}&apos;s price for this trip is <span className="font-semibold text-ink tabular-nums">{rupees(driverPrice)}</span>, from the prices saved on their screen.
          </p>
        )}
        {!pickedDriver && (
          <>
            <FormRow label="Driver's name" htmlFor="fl-dname" error={errors.driverName} required>
              <Input id="fl-dname" value={driverName} maxLength={80} onChange={(e) => setDriverName(e.target.value)} />
            </FormRow>
            <FormRow label="Driver's mobile" htmlFor="fl-dphone" error={errors.driverPhone} required help={own ? "Saved under Drivers for next time." : undefined}>
              <Input id="fl-dphone" value={driverPhone} maxLength={20} inputMode="tel" onChange={(e) => setDriverPhone(e.target.value)} />
            </FormRow>
          </>
        )}
      </div>
      <Actions pending={act.pending} label="Assign" onClick={save} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

// ---------------------------------------------------------------- the trip

function StartTrip({ ctx, startKm, onDone }: { ctx: FlowContext; startKm: number | null; onDone: (d: Done) => void }) {
  const [km, setKm] = useState(startKm != null ? String(startKm) : "");
  const [at, setAt] = useState(nowLocal);
  const act = useCrmAction();
  const start = () => act.run(async () => {
    const r = await startTripAction({ bookingId: ctx.bookingId, startKm: kmOrNull(km), startedAt: at });
    if (r.ok) onDone({ title: "Trip started", text: r.data ? "Send the customer the trip details with the driver's name and mobile." : undefined, share: r.data });
    return r;
  }, "Trip started", () => {});
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormRow label="Opening km (optional)" htmlFor="fl-skm" help="The odometer reading. You can add it later under Details.">
          <Input id="fl-skm" type="number" min={0} step={1} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />
        </FormRow>
        <FormRow label="Start time" htmlFor="fl-sat">
          <DateTimeField id="fl-sat" title="Trip start time" value={at} onChange={setAt} />
        </FormRow>
      </div>
      <Actions pending={act.pending} label="Start trip" disabled={!at} onClick={start} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

type Expense = { kind: "toll" | "parking" | "permit" | "other"; amount: string; paidBy: "company" | "driver" | "vendor" | "customer"; bill: boolean };
const EXPENSE_KINDS = [{ value: "toll", label: "Toll" }, { value: "parking", label: "Parking" }, { value: "permit", label: "State permit" }, { value: "other", label: "Other" }];

function CompleteTrip({ ctx, step, onDone }: { ctx: FlowContext; step: Extract<FlowStep, { key: "complete" }>; onDone: (d: Done) => void }) {
  const [endKm, setEndKm] = useState("");
  const [at, setAt] = useState(nowLocal);
  const [extraKm, setExtraKm] = useState("");
  const [kmRate, setKmRate] = useState(step.extraKmRate ? String(step.extraKmRate) : "");
  const [hours, setHours] = useState("");
  const [hourRate, setHourRate] = useState(step.extraHourRate ? String(step.extraHourRate) : "");
  const [vendorExtra, setVendorExtra] = useState("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const act = useCrmAction();
  const total = endKm.trim() !== "" && step.startKm != null ? num(endKm) - step.startKm : null;
  const payers = step.hasVendor
    ? [{ value: "vendor", label: "Vendor or their driver" }, { value: "company", label: "Our office" }, { value: "customer", label: "Customer" }]
    : [{ value: "driver", label: "Our driver" }, { value: "company", label: "Our office" }, { value: "customer", label: "Customer" }];
  const setExp = (i: number, patch: Partial<Expense>) => setExpenses((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch, ...(patch.paidBy ? { bill: patch.paidBy !== "customer" } : {}) } : x)));
  const billed = num(extraKm) * num(kmRate) + num(hours) * num(hourRate) + expenses.filter((x) => x.bill && x.paidBy !== "customer").reduce((s, x) => s + num(x.amount), 0);
  const save = () => act.run(async () => {
    const r = await completeTripAction({
      bookingId: ctx.bookingId, endKm: kmOrNull(endKm), endedAt: at, extraKm: num(extraKm), extraKmRate: num(kmRate), waitingHours: num(hours), waitingRate: num(hourRate),
      vendorExtra: num(vendorExtra),
      expenses: expenses.filter((x) => num(x.amount) > 0).map((x) => ({ kind: x.kind, amount: num(x.amount), paidBy: x.paidBy, bill: x.bill })),
    });
    if (!r.ok) setErrors(r.fieldErrors ?? {});
    else onDone({ title: "Trip completed", text: billed > 0 ? `Extras of ${rupees(billed)} go on the final invoice.` : undefined });
    return r;
  }, "Trip completed", () => {});

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormRow label="Closing km (optional)" htmlFor="fl-ekm" error={errors.endKm} help={step.startKm != null ? `Opening: ${step.startKm.toLocaleString("en-IN")} km` : undefined}>
          <Input id="fl-ekm" type="number" min={0} step={1} inputMode="numeric" value={endKm} onChange={(e) => setEndKm(e.target.value)} />
        </FormRow>
        <FormRow label="Total km" htmlFor="fl-tkm">
          <Input id="fl-tkm" readOnly value={total != null && total >= 0 ? `${total.toLocaleString("en-IN")} km` : ""} className="bg-surface/60" />
        </FormRow>
        <FormRow label="End time" htmlFor="fl-eat">
          <DateTimeField id="fl-eat" title="Trip end time" value={at} onChange={setAt} />
        </FormRow>
      </div>

      <section className="space-y-3 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-ink">Extras for the customer</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FormRow label="Extra km" htmlFor="fl-xkm"><Input id="fl-xkm" type="number" min={0} step="any" inputMode="decimal" value={extraKm} onChange={(e) => setExtraKm(e.target.value)} /></FormRow>
          <FormRow label="₹ per km" htmlFor="fl-xkr"><Input id="fl-xkr" type="number" min={0} step="any" inputMode="decimal" value={kmRate} onChange={(e) => setKmRate(e.target.value)} /></FormRow>
          <FormRow label={step.local ? "Extra hours" : "Waiting hours"} htmlFor="fl-wh"><Input id="fl-wh" type="number" min={0} step="any" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} /></FormRow>
          <FormRow label="₹ per hour" htmlFor="fl-whr"><Input id="fl-whr" type="number" min={0} step="any" inputMode="decimal" value={hourRate} onChange={(e) => setHourRate(e.target.value)} /></FormRow>
        </div>
        {step.hasVendor && ctx.canVendors && (
          <FormRow label="Vendor's extra charge (₹, optional)" htmlFor="fl-vx" help="What the vendor adds to their price for this trip. We add it to what we owe them. The customer's bill stays the same.">
            <Input id="fl-vx" type="number" min={0} step="any" inputMode="decimal" value={vendorExtra} className="sm:max-w-56" onChange={(e) => setVendorExtra(e.target.value)} />
          </FormRow>
        )}
      </section>

      <section className="space-y-3 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-ink">Tolls, parking and other expenses</h3>
        {expenses.map((x, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-surface/30 p-3 sm:grid-cols-[8rem_7rem_minmax(0,1fr)_auto] sm:items-end">
            <FormRow label="Type" htmlFor={`fl-ex-${i}-kind`}><Select id={`fl-ex-${i}-kind`} value={x.kind} onValueChange={(k) => setExp(i, { kind: k as Expense["kind"] })} options={EXPENSE_KINDS} /></FormRow>
            <FormRow label="Amount ₹" htmlFor={`fl-ex-${i}-amt`}><Input id={`fl-ex-${i}-amt`} type="number" min={0} step="any" inputMode="decimal" value={x.amount} onChange={(e) => setExp(i, { amount: e.target.value })} /></FormRow>
            <FormRow label="Who paid" htmlFor={`fl-ex-${i}-by`}><Select id={`fl-ex-${i}-by`} value={x.paidBy} onValueChange={(p) => setExp(i, { paidBy: p as Expense["paidBy"] })} options={payers} /></FormRow>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove expense ${i + 1}`} onClick={() => setExpenses((xs) => xs.filter((_, j) => j !== i))}><Trash2 aria-hidden /></Button>
            <div className="sm:col-span-4">
              <Checkbox checked={x.bill} disabled={x.paidBy === "customer"} onCheckedChange={(c) => setExp(i, { bill: c })}
                label={x.paidBy === "customer" ? "The customer paid it, so it isn't billed" : "Add it to the customer's final bill"} />
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setExpenses((xs) => [...xs, { kind: "toll", amount: "", paidBy: step.hasVendor ? "vendor" : "driver", bill: true }])}>
          <Plus aria-hidden /> Add expense
        </Button>
      </section>
      {billed > 0 && <p className="rounded-xl bg-surface/70 px-3.5 py-2.5 text-sm text-ink">Extras for the final bill: <strong className="tabular-nums">{rupees(billed)}</strong></p>}
      <Actions pending={act.pending} label="Complete trip" disabled={!at} onClick={save} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

// ---------------------------------------------------------------- paying out and closing

function PayPartner({ ctx, who, id, name, owed, paid, onDone }: { ctx: FlowContext; who: "vendor" | "driver"; id: string; name: string; owed: number | null; paid: number; onDone: (d: Done) => void }) {
  const balance = owed != null ? Math.max(0, Math.round((owed - paid) * 100) / 100) : null;
  const [amount, setAmount] = useState(balance ? String(balance) : "");
  const [mode, setMode] = useState("upi");
  const [paidOn, setPaidOn] = useState(todayIST);
  const [reference, setReference] = useState("");
  const act = useCrmAction();
  const save = () => act.run(async () => {
    const fields = { bookingId: ctx.bookingId, amount: num(amount), paidOn, mode, reference, notes: `Booking ${ctx.reference}` };
    const r = who === "vendor" ? await recordVendorPaymentAction({ vendorId: id, ...fields }) : await recordDriverPaymentAction({ driverId: id, ...fields });
    if (r.ok) {
      const left = balance != null ? Math.max(0, balance - num(amount)) : 0;
      onDone({ title: `${rupees(num(amount))} paid to ${name}`, text: left > 0.5 ? `${rupees(left)} is still owed to them.` : undefined });
    }
    return r;
  }, "Payment saved", () => {});
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface/70 p-3 text-sm">
        <div className="min-w-0"><dt className="text-xs text-muted">{who === "vendor" ? "Vendor" : "Driver"}</dt><dd className="truncate font-medium">{name}</dd></div>
        <div><dt className="text-xs text-muted">Paid so far</dt><dd className="font-medium tabular-nums">{rupees(paid)}</dd></div>
        {balance != null && <div><dt className="text-xs text-muted">Still owed</dt><dd className="font-semibold tabular-nums text-amber-700">{rupees(balance)}</dd></div>}
      </dl>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormRow label="Paying now (₹)" htmlFor="fl-pay"><Input id="fl-pay" type="number" min={0} step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></FormRow>
        <FormRow label="Paid by" htmlFor="fl-pmode"><Select id="fl-pmode" value={mode} onValueChange={setMode} options={PAYMENT_MODES.map((m) => ({ value: m.value, label: m.label }))} /></FormRow>
        <FormRow label="Date" htmlFor="fl-pdate"><DateField id="fl-pdate" value={paidOn} max={todayIST()} onChange={setPaidOn} /></FormRow>
        <FormRow label="Reference (optional)" htmlFor="fl-pref"><Input id="fl-pref" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} /></FormRow>
      </div>
      <Actions pending={act.pending} label="Save payment" disabled={num(amount) <= 0} onClick={save} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}

function CloseBooking({ ctx, step, onDone }: { ctx: FlowContext; step: Extract<FlowStep, { key: "close" }>; onDone: (d: Done) => void }) {
  const act = useCrmAction();
  const close = () => act.run(async () => {
    const r = await markSettledAction(ctx.bookingId);
    if (r.ok) onDone({ title: "Booking closed", text: step.profit != null ? `Profit on this trip: ${rupees(step.profit)}.` : undefined });
    return r;
  }, "Booking closed", () => {});
  return (
    <div className="space-y-4">
      {step.profit != null && (
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface/70 p-3 text-sm">
          <div><dt className="text-xs text-muted">Billed</dt><dd className="font-medium tabular-nums">{rupees(step.revenue ?? 0)}</dd></div>
          <div><dt className="text-xs text-muted">Costs</dt><dd className="font-medium tabular-nums">{rupees(step.costs ?? 0)}</dd></div>
          <div><dt className="text-xs text-muted">Profit</dt><dd className={cn("font-semibold tabular-nums", step.profit < 0 ? "text-red-600" : "text-emerald-700")}>{rupees(step.profit)}</dd></div>
        </dl>
      )}
      <Actions pending={act.pending} label="Close booking" onClick={close} error={act.msg && !act.msg.ok ? act.msg.text : null} />
    </div>
  );
}
