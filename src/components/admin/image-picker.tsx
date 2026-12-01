"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerMedia } from "@/modules/admin/actions";

const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export const IMAGE_TYPES = ACCEPT;

/** Signed direct upload to Cloudinary. Returns Cloudinary's response, which the server must still verify. */
export async function uploadRaw(file: File, folder = "general"): Promise<{ secure_url: string; width: number; height: number } & Record<string, unknown>> {
  if (!ACCEPT.includes(file.type)) throw new Error("Use JPG, PNG, WebP or AVIF images");
  const sigRes = await fetch("/api/admin/cloudinary-sign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder }) });
  if (!sigRes.ok) throw new Error((await sigRes.json().catch(() => ({}))).error ?? "Upload not available");
  const sig = await sigRes.json();
  if (file.size > sig.maxBytes) throw new Error(`Image must be under ${Math.round(sig.maxBytes / 1024 / 1024)} MB`);
  const fd = new FormData();
  fd.set("file", file);
  for (const k of ["timestamp", "folder", "allowed_formats", "overwrite", "unique_filename", "signature"]) fd.set(k, String(sig[k]));
  fd.set("api_key", sig.apiKey);
  const up = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, { method: "POST", body: fd });
  const result = await up.json();
  if (!up.ok) throw new Error(result.error?.message ?? "Upload failed");
  return result;
}

/** Signed direct upload to Cloudinary, then server-side verification + media library registration. */
export async function uploadToCloudinary(file: File, folder = "general"): Promise<{ url: string; width: number; height: number }> {
  const result = await uploadRaw(file, folder);
  const reg = await registerMedia(result);
  if (!reg.ok) throw new Error(reg.error);
  return { url: result.secure_url.replace("/upload/", "/upload/f_auto,q_auto/"), width: result.width, height: result.height };
}

export function ImagePicker({ value, onChange, id, folder }: { value: string; onChange: (url: string) => void; id: string; folder?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://res.cloudinary.com/… or /images/…" />
        <Button type="button" variant="secondary" onClick={() => file.current?.click()} disabled={busy} aria-label="Upload image">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
        </Button>
        <input ref={file} type="file" accept={ACCEPT.join(",")} className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true); setErr(null);
          try { onChange((await uploadToCloudinary(f, folder)).url); } catch (x) { setErr((x as Error).message); }
          setBusy(false);
          e.target.value = "";
        }} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value && <img src={value} alt="" className="h-24 rounded-lg border border-line object-cover" />}
      {err && <p className="text-xs text-red-600" role="alert">{err}</p>}
    </div>
  );
}
