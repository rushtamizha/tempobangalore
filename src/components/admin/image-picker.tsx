"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import imageLoader from "@/lib/image-loader";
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
  for (const k of ["timestamp", "folder", "allowed_formats", "overwrite", "unique_filename", "transformation", "signature"]) fd.set(k, String(sig[k]));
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

/**
 * One image: upload it, then Change or Remove it. The old image leaves Cloudinary and the media list when the form is
 * saved (unless something else still shows it); an upload that never gets saved goes in the daily sweep.
 */
export function ImagePicker({ value, onChange, id, folder }: { value: string; onChange: (url: string) => void; id: string; folder?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const pick = () => file.current?.click();
  return (
    <div>
      {value ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview, sized by Cloudinary */}
          <img src={imageLoader({ src: value, width: 320 })} alt="" className="h-16 w-24 shrink-0 rounded-lg bg-surface object-contain" />
          <div className="ml-auto flex gap-2 max-sm:w-full">
            <Button id={id} type="button" variant="outline" size="sm" className="max-sm:flex-1" loading={busy} onClick={pick}>
              {busy ? "Uploading" : "Change"}
            </Button>
            <Button type="button" variant="danger-ghost" size="sm" className="max-sm:flex-1" disabled={busy} onClick={() => { setErr(null); onChange(""); }}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <button id={id} type="button" onClick={pick} disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-5 text-sm font-medium text-muted transition-colors hover:border-ink/25 hover:bg-surface hover:text-ink disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
          {busy ? "Uploading" : "Upload image"}
        </button>
      )}
      <input ref={file} type="file" accept={ACCEPT.join(",")} className="hidden" tabIndex={-1} aria-hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setBusy(true); setErr(null);
        try { onChange((await uploadToCloudinary(f, folder)).url); } catch (x) {
          const m = (x as Error).message;
          setErr(m === "Cloudinary is not configured" ? "Image upload is not set up on this site yet." : m);
        }
        setBusy(false);
      }} />
      {err && <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>}
    </div>
  );
}
