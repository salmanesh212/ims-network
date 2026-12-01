# 06 — Milestone 0.5 Report: Foundation

Date: 2026-11-30. Branch: `ui-simplify-overview` (fork). Nothing committed or pushed.

## Decisions applied

Approved by the owner of the fork: the recommended options of `04_IMPLEMENTATION_ROADMAP.md`.

| # | Applied as |
| --- | --- |
| D1 | Supported local mode (Docker database, migrations, seed, development-only limiter) |
| D2 | `node:test` unit tests through existing `tsx`; Playwright for E2E using installed Edge/Chrome |
| D4–D6 | Recorded for Milestones 1, 3 and 4; no code yet |
| D7 | Dashboard keeps the simplified layout and restores the compact-view link |
| D3 | **Still open.** The recommendation was conditional on whether French is a product goal. No i18n code was added |
| D8 | Still open; nothing proposed upstream |

## What changed and why

| Change | Why | Files |
| --- | --- | --- |
| Removed the "disable all rate limits" bypass (risk L1) and added an in-memory development limiter with the same per-kind allowances as the Preview limiter | Local sign-in works without weakening limits; the limiter is inert outside `next dev` on a developer machine | `src/server/redis/rate-limit.ts` (one import, one fallback), new `src/server/redis/dev-rate-limit-core.ts`, `src/server/redis/dev-rate-limit.ts` |
| Restored the dashboard compact-view toggle (risk L2) | Keeps the zero-read option and the existing `Phase22 Offline` test | `src/app/(app)/dashboard/page.tsx` |
| Supported local stack | Replace the uncommitted workarounds with reviewed, documented scripts | `tools/local/*`, `package.json` scripts `dev:local`, `local:db`, `local:db:stop`, `local:migrate`, `local:seed`; `.env.example`; `.gitignore`; `docs/local-development.md` |
| Unit test harness | A standard way to add tests in later milestones, no new dependency | `tests/unit/*.test.ts`, `package.json` `test`, `tools/ci/validate.cjs` runs it |
| Playwright E2E | Browser-level checks of access boundaries | `@playwright/test` dev dependency (lockfile adds only `@playwright/test`, `playwright`, `playwright-core`), `playwright.config.ts`, `tests/e2e/*`, `package.json` `test:e2e` |

Earlier work on the same branch, not part of this milestone but still uncommitted: simplified dashboard and admin overview, `Suspense` wrappers on `/account-privacy` and `/account-recovery`.

Deviation from `02_TARGET_ARCHITECTURE.md`: routing every `neon(...)` call through `src/server/db` was **not** done. About ten modules import `neon` directly and existing mocked tests depend on those imports, so the change belongs with Milestone 1 when those modules are touched anyway. The local preload makes it unnecessary for local work.

## Database changes

None to the application schema. The local stack applies the nine existing migrations unchanged. The proxy's `neon_control_plane` table exists only in the local Docker database.

## Security implications

- The development limiter requires all three of `NODE_ENV=development`, no `VERCEL`/`VERCEL_ENV`, and `IMS_DEV_MEMORY_RATE_LIMIT=true`; unit tests cover each refusal case. It is the last fallback after Redis and the Preview limiter.
- The fetch preload only rewrites requests for `*.localtest.me` and is loaded only by `npm run dev:local`.
- Local scripts refuse any database URL that is not `*.localtest.me`. Docker ports are bound to 127.0.0.1.
- Test credentials are generated locally into the git-ignored `.local-credentials.txt`; E2E tests read them from there.
- The local database was recreated: earlier local test data (sessions, audit entries) was discarded; the two test accounts were recreated with the same passwords.

## Tests executed and actual results

| Check | Result |
| --- | --- |
| `npm test` (unit) | 13 passed, 0 failed |
| `npx playwright test` (Edge, local stack) | 4 passed: anonymous redirect, admin reaches `/admin`, member is redirected from `/admin` and has no admin link, directory search by company |
| `node tools/ci/validate.cjs` | **PASS** (48 steps: migration integrity, structural, mocked, typed, unit tests, TypeScript, ESLint) |
| `node tools/ci/check-repository.cjs` | PASS |
| `npm run build` | Succeeded (compiled in 110 s) |
| `npm run local:migrate` twice | 9 applied, then 0 applied (idempotent) |
| `npm run local:seed` twice | 9 created, then 0 created (idempotent) |
| `npm audit` | 14 moderate, 0 high, 0 critical. All in development tooling: `esbuild` via `drizzle-kit`, `minimatch` via ESLint and shadcn. The lockfile change touches only the three Playwright packages, so the new `minimatch` advisory does not come from this milestone |

Not run: E2E in CI (it needs the local Docker stack); the build against hosted services.

## Known issues

- D3 (localization) undecided.
- Next.js warns that it ignored a `package-lock.json` in the user's home folder; harmless, but removing that stray file silences it.
- Node 24.16 is used locally while CI pins 26.13.
- Playwright runs against the dev server, so the first run of each page includes compilation time.

## Recommended next milestone

Milestone 1 — Profile foundation, after deciding D3 and committing this foundation as its own commit (the rate-limit and dashboard changes are now safe to commit).
