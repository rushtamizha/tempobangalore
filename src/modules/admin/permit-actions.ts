"use server";

import { revalidatePath } from "next/cache";
import { serviceClient } from "@/lib/supabase/admin";
import { audit } from "@/modules/admin/audit";
import { revalidateContent } from "@/modules/admin/revalidate";
import { requireAdmin } from "@/modules/auth/guard";
import { fail, invalid, type Result } from "@/modules/crm/server/common";
import { permitsSchema } from "./permits";

type Saved = { id: string; state_name: string; amount: number; keywords: string[] | null; is_active: boolean };

/**
 * Saves the State permits list: one amount per state for every vehicle. Rows keep their ids; a state taken off the
 * list is deleted, since nothing else points at it (fares copy the amount when they're made).
 */
export async function savePermitsAction(raw: unknown): Promise<Result> {
  const admin = await requireAdmin("pricing");
  const p = permitsSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const db = serviceClient();
  const { data, error: loadError } = await db.from("permit_charges").select("id, state_name, amount, keywords, is_active").is("model_id", null);
  if (loadError) return fail("Could not load the saved permits. Try again.");
  const saved = new Map(((data ?? []) as Saved[]).map((r) => [r.id, r]));
  const places = (k: string[]) => [...new Set(k.map((x) => x.trim()).filter(Boolean))];

  const fresh: { state_name: string; amount: number; keywords: string[]; is_active: boolean }[] = [];
  const kept = new Set<string>();
  for (const r of p.data.rows) {
    const row = { state_name: r.state_name, amount: r.amount!, keywords: places(r.keywords), is_active: true };
    const old = r.id ? saved.get(r.id) : undefined;
    if (!old) { fresh.push(row); continue; }
    kept.add(old.id);
    const same = old.state_name === row.state_name && Number(old.amount) === row.amount && old.is_active
      && JSON.stringify(old.keywords ?? []) === JSON.stringify(row.keywords);
    if (same) continue;
    const { error } = await db.from("permit_charges").update({ ...row, updated_at: new Date().toISOString() }).eq("id", old.id).is("model_id", null);
    if (error) return fail("Some permits were not saved. Try again.");
  }
  if (fresh.length) {
    const { error } = await db.from("permit_charges").insert(fresh);
    if (error) return fail("Some permits were not saved. Try again.");
  }
  const gone = [...saved.keys()].filter((id) => !kept.has(id));
  if (gone.length) {
    const { error } = await db.from("permit_charges").delete().in("id", gone).is("model_id", null);
    if (error) return fail("A removed state is still on the list. Try again.");
  }

  await audit(admin, "update", "permit_charges", null, {
    before: [...saved.values()].map((r) => ({ state: r.state_name, amount: Number(r.amount) })),
    after: p.data.rows.map((r) => ({ state: r.state_name, amount: r.amount })),
  });
  revalidateContent(["pricing"]);
  revalidatePath("/admin/permits");
  return { ok: true };
}
