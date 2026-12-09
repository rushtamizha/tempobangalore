"use server";

import { z } from "zod";
import { requireAdmin } from "@/modules/auth/guard";
import { can } from "@/modules/auth/permissions";
import { DELETE_CHECKS } from "./in-use";

export type DeleteCheck = { impact: string | null; blocked: string | null };

/** For a list's delete pop-up: what else goes with the record, and why this person can't delete it, if they can't. */
export async function checkDeleteAction(key: string, id: string): Promise<DeleteCheck> {
  const check = DELETE_CHECKS[key];
  if (!check || !z.string().uuid().safeParse(id).success) return { impact: null, blocked: null };
  const admin = await requireAdmin(check.perm);
  const [impact, ownerOnly] = await Promise.all([
    check.impact(id),
    check.ownerOnly && !can(admin.role, "system") ? check.ownerOnly.when(id) : Promise.resolve(false),
  ]);
  return { impact, blocked: ownerOnly ? check.ownerOnly?.message ?? null : null };
}
