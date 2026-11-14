"use client";

import { Copy, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { updateMediaAlt } from "@/modules/admin/actions";
import { uploadToCloudinary } from "./image-picker";

interface Media { id: string; url: string; alt: string; width: number | null; height: number | null; bytes: number | null; created_at: string }

export function MediaLibrary({ items }: { items: Media[] }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Media Library</h1>
        <Button onClick={() => file.current?.click()} loading={busy}><Upload aria-hidden /> Upload images</Button>
        <input ref={file} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          setBusy(true); setErr(null);
          for (const f of files) { try { await uploadToCloudinary(f, "library"); } catch (x) { setErr(`${f.name}: ${(x as Error).message}`); } }
          setBusy(false); e.target.value = ""; router.refresh();
        }} />
      </div>
      <p className="text-sm text-muted">JPG, PNG, WebP or AVIF up to 8 MB. Uploads are signed server-side and stored in Cloudinary; copy a URL into any image field.</p>
      {err && <Alert tone="error">{err}</Alert>}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((m) => (
          <li key={m.id} className="panel">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url.replace("/upload/", "/upload/w_400,c_fill,h_260/")} alt={m.alt} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-2 p-3 text-xs">
              <p className="text-muted">{m.width}×{m.height} · {m.bytes ? `${Math.round(m.bytes / 1024)} KB` : ""}</p>
              <Input defaultValue={m.alt} placeholder="Alt text" className="h-9 text-xs" onBlur={(e) => e.target.value !== m.alt && start(() => { void updateMediaAlt(m.id, e.target.value); })} />
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(m.url)}><Copy aria-hidden /> Copy URL</Button>
            </div>
          </li>
        ))}
        {!items.length && <li className="text-muted">No media yet.</li>}
      </ul>
    </div>
  );
}
