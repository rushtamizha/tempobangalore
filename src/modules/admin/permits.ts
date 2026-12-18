import { z } from "zod";

export { INDIAN_STATES, STATE_PLACES } from "@/modules/fares/states";

const money = z.coerce.number().min(0, "Can't be negative").max(1_000_000, "Too large").nullable();

/** The State permits list: one amount per state for every vehicle, and the places that count as that state. */
export const permitsSchema = z.object({
  rows: z.array(z.object({
    id: z.string().uuid().nullable(),
    state_name: z.string().trim().max(60),
    amount: money,
    keywords: z.array(z.string().trim().min(1).max(60)).max(60, "Up to 60 places"),
  }).strict()).max(40, "Up to 40 states"),
}).strict().superRefine((v, ctx) => {
  const seen = new Set<string>();
  v.rows.forEach((r, i) => {
    if (!r.state_name) ctx.addIssue({ code: "custom", path: ["rows", i, "state_name"], message: "Choose the state" });
    else if (seen.has(r.state_name.toLowerCase())) ctx.addIssue({ code: "custom", path: ["rows", i, "state_name"], message: "This state is already listed" });
    seen.add(r.state_name.toLowerCase());
    if (!r.amount) ctx.addIssue({ code: "custom", path: ["rows", i, "amount"], message: "Add the amount" });
  });
});
export type PermitsInput = z.infer<typeof permitsSchema>;
