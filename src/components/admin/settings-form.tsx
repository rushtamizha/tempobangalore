"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { saveSettings } from "@/modules/admin/actions";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import type { BookingSettings, SiteSettings } from "@/modules/content/types";
import { Switch } from "@/components/ui/checkbox";
import { Repeater, TagsInput } from "./fields";
import { ActionBar, FormRow, Panel, SaveStatus } from "./ui";
import { ImagePicker } from "./image-picker";

/** Save one settings group; `current` is the payload as it stands, compared with the last saved one. */
function useSaver(key: "site" | "booking", initial: unknown, current: unknown) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string; errors?: Record<string, string> } | null>(null);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const dirty = JSON.stringify(current) !== saved;
  useUnsavedWarning(dirty);
  const save = () => {
    const snapshot = JSON.stringify(current);
    start(async () => {
      const r = await saveSettings(key, current);
      if (r.ok) setSaved(snapshot);
      setMsg(r.ok ? { ok: true, text: "Settings saved" } : { ok: false, text: r.error, errors: r.fieldErrors });
    });
  };
  return { msg, pending, save, dirty };
}

// Settings fields share the admin FormRow layout.
const L = ({ label, children, wide, err, help }: { label: string; children: React.ReactNode; wide?: boolean; err?: string; help?: string }) => (
  <FormRow label={label} wide={wide} error={err} help={help}>{children}</FormRow>
);
const Group = ({ title, children, cols = 2 }: { title: string; children: React.ReactNode; cols?: 2 | 3 }) => (
  <div className="border-t border-line pt-5 first:border-0 first:pt-0">
    <h3 className="mb-4 text-xs font-medium text-muted">{title}</h3>
    <div className={`grid grid-cols-1 gap-4 ${cols === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>{children}</div>
  </div>
);

export function SiteSettingsForm({ initial }: { initial: SiteSettings }) {
  const [s, setS] = useState(initial);
  const [rating, setRating] = useState(Boolean(initial.googleRating));
  // The rating is only saved while its switch is on.
  const payload = (x: SiteSettings, on: boolean) => ({ ...x, googleRating: on ? x.googleRating : null });
  const { msg, pending, save, dirty } = useSaver("site", payload(initial, Boolean(initial.googleRating)), payload(s, rating));
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const e = msg?.errors ?? {};
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); save(); }} className="space-y-4 sm:space-y-6">
      <Panel title="Business & branding" description="Name, address and phone are used across the site and in Google structured data." bodyClassName="space-y-5">
      <Group title="Business details">
        <L label="Brand name" err={e.name}><Input value={s.name} onChange={(x) => set("name", x.target.value)} /></L>
        <L label="Legal / Google Business name" err={e.legalName}><Input value={s.legalName} onChange={(x) => set("legalName", x.target.value)} /></L>
        <L label="Tagline" wide><Input value={s.tagline} onChange={(x) => set("tagline", x.target.value)} /></L>
        <L label="Phone" err={e.phone}><Input value={s.phone} onChange={(x) => set("phone", x.target.value)} /></L>
        <L label="WhatsApp"><Input value={s.whatsapp} onChange={(x) => set("whatsapp", x.target.value)} /></L>
        <L label="Contact email" err={e.email}><Input type="email" value={s.email} onChange={(x) => set("email", x.target.value)} /></L>
        <L label="Business hours"><Input value={s.hours} onChange={(x) => set("hours", x.target.value)} /></L>
        <L label="Street address" wide><Input value={s.address.street} onChange={(x) => set("address", { ...s.address, street: x.target.value })} /></L>
        <L label="City"><Input value={s.address.locality} onChange={(x) => set("address", { ...s.address, locality: x.target.value })} /></L>
        <L label="State"><Input value={s.address.region} onChange={(x) => set("address", { ...s.address, region: x.target.value })} /></L>
        <L label="PIN code"><Input value={s.address.postalCode} onChange={(x) => set("address", { ...s.address, postalCode: x.target.value })} /></L>
        <L label="Map coordinates (lat, lng)">
          <Input value={s.geo ? `${s.geo.lat}, ${s.geo.lng}` : ""} placeholder="12.9716, 77.5946" onChange={(x) => {
            const [lat, lng] = x.target.value.split(",").map((n) => Number(n.trim()));
            set("geo", Number.isFinite(lat) && Number.isFinite(lng) && x.target.value.includes(",") ? { lat: lat!, lng: lng! } : null);
          }} />
        </L>
        <L label="Logo"><ImagePicker id="logo" value={s.logoUrl} onChange={(v) => set("logoUrl", v)} folder="branding" /></L>
        <L label="Default hero image"><ImagePicker id="hero" value={s.heroImageUrl} onChange={(v) => set("heroImageUrl", v)} folder="branding" /></L>
      </Group>
      <Group title="Social & reviews">
        {(["instagram", "facebook", "youtube", "x"] as const).map((k) => (
          <L key={k} label={k} err={e[`socials.${k}`]}><Input value={s.socials[k] ?? ""} placeholder="https://" onChange={(x) => set("socials", { ...s.socials, [k]: x.target.value })} /></L>
        ))}
        <L label="Google review link" wide err={e.googleReviewsUrl}
          help={`Copy it from "Ask for reviews" in your Google Business Profile. The home page's "Review us on Google" button opens it.`}>
          <Input value={s.googleReviewsUrl} placeholder="https://g.page/r/…/review" onChange={(x) => set("googleReviewsUrl", x.target.value)} />
        </L>
        <div className="rounded-xl border border-line bg-surface/40 px-3.5 py-3 md:col-span-2">
          <Switch checked={rating} onCheckedChange={setRating} label="Show Google rating" description="Only enter your genuine, current rating from your Google Business profile." />
        </div>
        {rating && (
          <>
            <L label="Rating (e.g. 4.8)"><Input value={s.googleRating?.value ?? ""} onChange={(x) => set("googleRating", { value: Number(x.target.value), count: s.googleRating?.count ?? 0, verifiedAt: new Date().toISOString().slice(0, 10) })} /></L>
            <L label="Number of reviews"><Input value={s.googleRating?.count ?? ""} onChange={(x) => set("googleRating", { value: s.googleRating?.value ?? 0, count: Number(x.target.value), verifiedAt: new Date().toISOString().slice(0, 10) })} /></L>
          </>
        )}
      </Group>
      <Group title="Booking terms">
        <L label="Cancellation terms" wide><Textarea rows={3} value={s.cancellationTerms} onChange={(x) => set("cancellationTerms", x.target.value)} /></L>
        <L label="Default inclusions"><TagsInput id="inc" value={s.defaultInclusions} onChange={(v) => set("defaultInclusions", v)} /></L>
        <L label="Default exclusions"><TagsInput id="exc" value={s.defaultExclusions} onChange={(v) => set("defaultExclusions", v)} /></L>
      </Group>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={pending} className="max-sm:flex-1">Save business settings</Button>
        <SaveStatus dirty={dirty} msg={msg} />
      </ActionBar>
    </form>
  );
}

export function BookingSettingsForm({ initial }: { initial: BookingSettings }) {
  const [s, setS] = useState(initial);
  const { msg, pending, save, dirty } = useSaver("booking", initial, s);
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); save(); }} className="space-y-4 sm:space-y-6">
      <Panel title="Booking rules" description="Limits and local packages offered in the public booking form." bodyClassName="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <L label="Minimum notice (hours)"><Input type="number" value={s.minLeadHours} onChange={(x) => setS({ ...s, minLeadHours: Number(x.target.value) })} /></L>
        <L label="Max advance booking (days)"><Input type="number" value={s.maxAdvanceDays} onChange={(x) => setS({ ...s, maxAdvanceDays: Number(x.target.value) })} /></L>
        <L label="Max trip length (days)"><Input type="number" value={s.maxTripDays} onChange={(x) => setS({ ...s, maxTripDays: Number(x.target.value) })} /></L>
      </div>
      <p className="text-xs text-muted">Note: the public form also enforces the built-in limits (3 h notice, 365 days, 30-day trips); adjust src/modules/bookings/schemas.ts if you need wider bounds.</p>
      <div>
        <p className="mb-2 text-[13px] font-semibold text-ink/85">Local packages offered in the booking form</p>
        <Repeater f={{ name: "localPackages", label: "Packages", type: "repeater", sub: [{ name: "label", label: "Label", type: "text" }, { name: "hours", label: "Hours", type: "number" }, { name: "km", label: "Km", type: "number" }] }}
          value={s.localPackages as unknown as Record<string, unknown>[]} onChange={(v) => setS({ ...s, localPackages: v as BookingSettings["localPackages"] })} options={{}} />
      </div>
      </Panel>
      <ActionBar>
        <Button type="submit" loading={pending} className="max-sm:flex-1">Save booking rules</Button>
        <SaveStatus dirty={dirty} msg={msg} />
      </ActionBar>
    </form>
  );
}
