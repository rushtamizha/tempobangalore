/**
 * Protected provisioning script — the ONLY way to create administrators (there is no signup endpoint).
 *   npm run admin:provision                       (uses ADMIN_EMAIL / ADMIN_PASSWORD from .env)
 *   npm run admin:provision -- owner@ttbooking.in [owner|admin|editor]
 * Requires SUPABASE_SERVICE_ROLE_KEY in .env. The email must also be listed in ADMIN_EMAILS.
 * The admin sets up TOTP MFA on first login at /admin/mfa.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";

async function main() {
  const [argEmail, role = "owner"] = process.argv.slice(2);
  const email = argEmail || process.env.ADMIN_EMAIL || "";
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("Set ADMIN_EMAIL in .env or run: npm run admin:provision -- <email> [owner|admin|editor]");
  if (!["owner", "admin", "editor"].includes(role)) throw new Error("Role must be owner, admin or editor");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  const allow = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!allow.includes(email.toLowerCase())) console.warn(`⚠ ${email} is not in ADMIN_EMAILS — add it or login will be refused.`);

  let password = process.env.ADMIN_PASSWORD ?? "";
  if (!password && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question("Password (leave empty to generate a strong one): ");
    rl.close();
  }
  const generated = !password;
  if (generated) password = randomBytes(18).toString("base64url");
  if (password.length < 14) throw new Error("Use a password of at least 14 characters");

  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let user = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (user) {
    const { error } = await db.auth.admin.updateUserById(user.id, { password });
    if (error) throw error;
    console.log("Updated password for existing user.");
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    user = data.user!;
    console.log("Created auth user.");
  }
  const { error } = await db.from("admin_profiles").upsert({ id: user.id, email, role, is_active: true });
  if (error) throw error;
  console.log(`✔ ${email} provisioned as ${role}.${generated ? `\n  Generated password (store it in your password manager now): ${password}` : ""}`);
  console.log("  Next: sign in at /admin/login and enrol your authenticator app.");
  if (process.env.ADMIN_PASSWORD) console.log("  Remove ADMIN_PASSWORD from .env now that the account exists.");
}

main().catch((e) => {
  console.error("✖", e.message ?? e);
  process.exit(1);
});
