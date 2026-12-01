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

// Crawlers that read the HTML as it arrives instead of running the page, so the title, description, canonical and
// robots tags must be in <head>. For everyone else Next.js streams them into the body on pages rendered per request.
// Next.js's own list first, then Googlebot and the AI search and answer crawlers.
const htmlLimitedBots = new RegExp(
  [
    String.raw`[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight`,
    String.raw`Googlebot|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|anthropic-ai|PerplexityBot|Perplexity-User|Amazonbot|CCBot|cohere-ai|Meta-ExternalAgent|Meta-ExternalFetcher|Bytespider|DuckAssistBot|MistralAI-User|TelegramBot|Pinterestbot`,
  ].join("|"),
  "i",
);

const config: NextConfig = {
  poweredByHeader: false,
  htmlLimitedBots,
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
  // PDF documents (invoices, quotations, receipts, vouchers) render on the server with react-pdf, which reads
  // the Inter font files and the logo from disk. Keep react-pdf out of the bundle and ship those files with the
  // routes that render PDFs.
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: {
    "/api/admin/documents/**": ["./node_modules/@expo-google-fonts/inter/{400Regular,600SemiBold,700Bold}/*.ttf", "./public/images/logo.png"],
    "/api/d/**": ["./node_modules/@expo-google-fonts/inter/{400Regular,600SemiBold,700Bold}/*.ttf", "./public/images/logo.png"],
    "/admin/**": ["./node_modules/@expo-google-fonts/inter/{400Regular,600SemiBold,700Bold}/*.ttf", "./public/images/logo.png"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
