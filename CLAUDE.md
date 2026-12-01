# TakaStudio

Booking platform for TakaStudio, a themed photography studio in Malaysia. The full requirements,
design, API spec and test plan are in `TakaStudio Digital Platform Documentation.docx` (the spec);
read the relevant section before building a feature and keep the code consistent with it.

## Stack

React 19 + Vite + TypeScript (strict) + Tailwind 4, React Router. Supabase (Postgres, Auth,
Edge Functions, Storage, pg_cron). Hosted on Cloudflare Pages. npm only.

## Commands

- `npm run dev` - app on http://localhost:5173 (needs `.env.local`, see `.env.example`)
- `npm run db:start` / `db:stop` / `db:reset` - local Supabase (Docker must be running)
- `npm run check` - lint (oxlint), format check (Prettier), typecheck, unit tests (Vitest)
- `npm run db:test` - pgTAP database tests in `supabase/tests/database`
- `npm run test:e2e` - Playwright on phone (Pixel 7) and desktop; needs local Supabase running
- `npm run build` - production build

Local Supabase uses ports 5532x (not the default 5432x) so it can run beside other local projects.

## Rules

- Every table in `public` has row-level security; the baseline pgTAP test fails otherwise.
- Public writes go through Edge Functions only, never direct table writes from the browser.
- The studio address and customer details must never be readable by visitors. Test it.
- No secrets in code or `VITE_*` variables; the browser only gets the publishable key.
- Store times as `timestamptz`; display in Asia/Kuala_Lumpur.
- Business rules (pricing, collisions) live in database functions; the spec (1.5, 2.3) is the source of truth.
- Organise code by feature under `src/features/<feature>/`; shared code in `src/lib/`.
- Conventional Commits. Ask before committing or pushing.
