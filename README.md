# TakaStudio

Booking platform for TakaStudio, a themed photography studio: theme showcase, availability
calendar, enquiries reviewed by the studio, manual DuitNow/cash payments, and an admin dashboard.

## Run locally

Requirements: Node 24+, Docker Desktop.

```sh
npm install
npm run db:start                 # local Supabase on ports 5532x
cp .env.example .env.local       # fill VITE_SUPABASE_PUBLISHABLE_KEY from: npx supabase status -o env
                                 # (the Turnstile key in it is Cloudflare's always-pass test key)
npm run dev                      # http://localhost:5173, health check at /health
```

## Checks

```sh
npm run check      # lint, format, typecheck, unit tests
npm run db:test    # database tests (pgTAP)
npm run test:e2e   # end-to-end tests (Playwright, phone and desktop)
```

CI runs all of these on every pull request, plus a gitleaks secret scan.

## Deployment

- Front end: a Cloudflare Worker serving the built app as static assets (`wrangler.jsonc`),
  built and deployed by Workers Builds on every push to `main`. `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_TURNSTILE_SITE_KEY` must be set as Workers Builds
  **build** variables (Vite bakes them into the bundle); runtime variables do not reach the app.
- Backend: one Supabase project (production). Staging is the local Supabase stack, which CI
  recreates from the migrations for every pull request.
- Database migrations: applied to production only by a manual run of the "Deploy database
  migrations" workflow.
- Daily keep-alive and weekly encrypted backup run as GitHub Actions.
  Restore steps: [docs/RESTORE.md](docs/RESTORE.md).
- One-time production setup (Auth settings, email secrets, Owner account, logo, captcha):
  [docs/SETUP.md](docs/SETUP.md).
