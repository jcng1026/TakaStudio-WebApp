# TakaStudio

Booking platform for TakaStudio, a themed photography studio: theme showcase, availability
calendar, enquiries reviewed by the studio, manual DuitNow/cash payments, and an admin dashboard.

## Run locally

Requirements: Node 24+, Docker Desktop.

```sh
npm install
npm run db:start                 # local Supabase on ports 5532x
cp .env.example .env.local       # fill VITE_SUPABASE_PUBLISHABLE_KEY from: npx supabase status -o env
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

- Front end: Cloudflare Pages (preview deployment per pull request, production from `main`).
- Backend: Supabase (separate staging and production projects).
- Database migrations: applied to staging on merge, to production by a manual workflow run.
- Daily keep-alive (staging and production) and weekly encrypted backup run as GitHub Actions.
  Restore steps: [docs/RESTORE.md](docs/RESTORE.md).
