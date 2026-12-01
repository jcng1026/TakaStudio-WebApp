# Decisions that change the spec

Decisions made after the spec (`TakaStudio Digital Platform Documentation.docx`) was written.
Each one lists the spec sections that still need updating; remove the note once the spec is updated.

## 2026-12-01: One Supabase project, no hosted staging

**Decision:** use a single Supabase project (production). The local Supabase stack, which CI rebuilds
from the migrations on every pull request, takes the place of a hosted staging project.

**Why:** the Supabase free plan allows two active projects and one slot is already used by another
project.

**Consequences:**

- Migrations reach production only through a manual run of the "Deploy database migrations" workflow,
  after the release gate in `CLAUDE.md`.
- Tests the spec runs "against staging" (nightly E2E, OWASP ZAP SEC-11, k6 SCL-05, sqlmap SEC-01) run
  against the local stack or CI instead; scans of the deployed site run against production in a quiet
  hour, read-only.
- Revisit if a paid plan or a freed slot makes a hosted staging project possible.

**Spec sections to update:** 2.1 (risk register), 2.5.1 and 2.5.8-2.5.9 (where tests run),
2.4 Definition of Done ("Deployed to staging"), 2.6 environments table and release checklist.

## 2026-12-01: Cloudflare Worker with static assets instead of Cloudflare Pages

**Decision:** the front end is a Cloudflare Worker serving the Vite build as static assets
(`wrangler.jsonc`, single-page-application fallback), built and deployed by Workers Builds.

**Why:** chosen when setting up Cloudflare; Workers with static assets is Cloudflare's recommended
option for new sites. `public/_headers` works the same way, so the security headers are unchanged.

**Consequences:** `VITE_*` values are Workers Builds build variables. Preview builds of other branches,
if enabled, use the same build variables and therefore the production database; this must be split
before customer data exists (Phase 2).

**Spec sections to update:** 1.5.5 (Hosting), 2.1 technology stack, 2.3 architecture, 2.6 deployment,
environments and rollback plan.
