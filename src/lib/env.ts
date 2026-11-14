import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("TTBooking.in <bookings@ttbooking.in>"),
  ADMIN_NOTIFY_EMAIL: z.string().email().optional(),
  ADMIN_EMAILS: z.string().default(""),
  // Admin login (server-only; never NEXT_PUBLIC). See src/modules/auth/credentials.ts
  ADMIN_EMAIL: z.string().email().optional().or(z.literal("").transform(() => undefined)),
  ADMIN_PASSWORD: z.string().optional().transform((v) => v || undefined),
  ADMIN_PASSWORD_HASH: z.string().optional().transform((v) => v || undefined),
  ADMIN_SESSION_SECRET: z.string().optional().transform((v) => v || undefined),
  CRON_SECRET: z.string().min(16).optional(),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
});

// Empty values in .env (e.g. `KEY=`) count as "not set" rather than failing validation.
export const env = schema.parse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== "")));

export const adminEmailAllowList = env.ADMIN_EMAILS.split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const isSupabaseConfigured = Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
