import Image, { type ImageProps } from "next/image";

/**
 * next/image wrapper. Cloudinary photos get resized copies from Cloudinary (src/lib/image-loader.ts). Everything
 * else is served as it is: local files in public/ are already web-sized, and Vercel's image optimiser isn't used.
 */
export function SmartImage(props: ImageProps) {
  const src = typeof props.src === "string" ? props.src : null;
  const resizable = src !== null && src.startsWith("https://res.cloudinary.com/") && src.includes("/upload/") && !/\.svg(\?|$)/i.test(src);
  return <Image {...props} alt={props.alt} unoptimized={props.unoptimized ?? !resizable} />;
}
