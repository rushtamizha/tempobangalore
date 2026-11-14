# TTBooking.in

## Layout

On phones (below `sm`), card and tile grids use one column: `grid-cols-1 sm:grid-cols-2 …`. Only controls keep several columns on phones: the bottom tab bar, calendars, tabs and segmented switches, side-by-side button pairs, and short label/value rows inside a single card. Wide tables switch to one card per row below `md` (see `src/components/admin/data-table.tsx` and `src/components/cms/tariff-table.tsx`).

## Writing

Write all user-facing copy with the `/no-ai-slop` skill (`~/.claude/skills/no-ai-slop`). This covers site pages, CMS content in Supabase, `supabase/seed.sql`, `src/modules/content/demo.ts`, emails and UI text. In practice:

- Use plain, specific sentences: seats, routes, fares, policies.
- Avoid the skill's banned words and filler phrases.
- Avoid binary contrasts ("not X, it's Y"), colon reveals, self-answered questions, puffery and mic-drop endings.
- Use no em dashes in short copy. Ranges like 12–26 keep the en dash.

Only state what the business actually offers: the fleet, the tariff, and the booking and cancellation policy in Admin → Settings. Never invent ratings, customer counts, partnerships or service promises. Leave customer testimonials word for word.
