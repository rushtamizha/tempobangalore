/**
 * next/image loader (next.config.ts → images.loaderFile). Cloudinary resizes its own photos: f_auto picks WebP or
 * AVIF for the browser, q_auto the quality, c_limit never enlarges. Nothing goes through Vercel's image optimiser,
 * which has a monthly limit. Local files are passed `unoptimized` where they're used (see SmartImage), so they never
 * reach this loader; they're already sized for the web.
 */
export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (!src.startsWith("https://res.cloudinary.com/") || !src.includes("/upload/")) return src;
  // Stored URLs already carry f_auto,q_auto (modules/admin/cloudinary.ts); swap it for the sized version.
  return src.replace(/\/upload\/(?:f_auto,q_auto\/)?/, `/upload/f_auto,${quality ? `q_${quality}` : "q_auto"},c_limit,w_${width}/`);
}
