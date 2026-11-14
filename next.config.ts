import type { NextConfig } from "next";
import { readdirSync } from "node:fs";
import path from "node:path";

/**
 * Photos in public/images/hero/, listed once at build time and exposed as HERO_IMAGES. Server code then never reads
 * the filesystem at runtime, which serverless/edge hosts (Vercel functions, Cloudflare) don't provide for public/.
 */
function heroImages(): string[] {
  try {
    return readdirSync(path.join(process.cwd(), "public/images/hero"))
      .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
      .sort()
      .map((f) => `/images/hero/${f}`);
  } catch {
    return [];
  }
}

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";

// Static CSP (no per-request nonce) so published SEO pages stay statically renderable / ISR-cacheable.
// Next.js hydration requires inline scripts, hence 'unsafe-inline' for script-src; object/base/frame
// restrictions and the strict connect/img allow-lists still provide meaningful protection.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://maps.googleapis.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com https://maps.gstatic.com https://maps.googleapis.com",
  "font-src 'self'",
  `connect-src 'self' ${supabase} https://api.cloudinary.com https://maps.googleapis.com https://places.googleapis.com`,
  "frame-src https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const config: NextConfig = {
  poweredByHeader: false,
  env: { HERO_IMAGES: JSON.stringify(heroImages()) },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'none'; style-src 'unsafe-inline'; sandbox;",
  },
  experimental: {
    serverActions: { bodySizeLimit: "1mb" },
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
