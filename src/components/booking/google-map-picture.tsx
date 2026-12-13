"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A Google map picture with the route drawn over it. The picture comes straight from Google with the website's key, so
 * if Google refuses it, the whole map goes: a line without the map under it shows nothing useful.
 */
export function GoogleMapPicture({ src, width, height, alt, className, children }: {
  src: string; width: number; height: number; alt: string; className?: string; children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The picture can fail before React is listening for it.
  useEffect(() => { if (img.current?.complete && !img.current.naturalWidth) setFailed(true); }, []);
  if (failed) return null;
  return (
    <div className={cn("relative", className)} style={{ aspectRatio: `${width} / ${height}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Google doesn't allow its map pictures to be resized or stored */}
      <img ref={img} src={src} width={width} height={height} alt={alt} onError={() => setFailed(true)} className="absolute inset-0 size-full" />
      <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 size-full" aria-hidden>{children}</svg>
    </div>
  );
}
