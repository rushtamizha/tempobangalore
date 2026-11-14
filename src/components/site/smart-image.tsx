import Image, { type ImageProps } from "next/image";

/** next/image wrapper: Cloudinary/remote images are optimised; local SVG placeholders are served as-is. */
export function SmartImage(props: ImageProps) {
  const src = typeof props.src === "string" ? props.src : "";
  return <Image {...props} alt={props.alt} unoptimized={props.unoptimized ?? src.endsWith(".svg")} />;
}
