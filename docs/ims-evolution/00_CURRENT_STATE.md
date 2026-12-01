# 00 — Current State of IMS Network

Milestone 0 audit. Status: draft for owner review. No application code was changed for this milestone.

## Audit scope and method

- Repository: fork `salmanesh212/ims-network` of `hicham-4r/ims-network`, base commit `6436411` (v1.0.1, "support surname and partial name searches").
- Inspected: Drizzle schema (`src/server/db/*`), the nine SQL migrations, server modules for account state, auth, members, profile, messaging, moderation, privacy, avatar, Redis and realtime entry points, app routes, navigation shell, `next.config.ts`, `vercel.json`, CI workflow and `tools/ci/validate.cjs`, existing ADRs and architecture docs.
- Executed: the app locally (Docker PostgreSQL + local Neon HTTP proxy), `tsc --noEmit`, ESLint on edited files, `npm audit`, and `node tools/ci/validate.cjs` (results in "Quality gate" below).
- Not read line by line: the realtime relay internals (`src/server/realtime/*` beyond entry points), the full admin/owner action set, and every UI component. Findings about those areas are marked as such.

## Product summary

IMS Network is a private professional network for ESITH IMS alumni. Registration is open; access requires an administrator to move the account from `PENDING_APPROVAL` to `ACTIVE`. Members get a directory, profiles, one-to-one messaging with realtime notices, incoming-message notifications, a moderation/report flow, password change, recovery codes, data export and deletion requests. The app is an installable PWA.

## Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Web | Next.js 16.4.6 (App Router, `cacheComponents`, `partialPrefetching`), React 19.3, TypeScript, Tailwind 4, shadcn/ui | Next 16 has breaking changes vs. older versions (see `AGENTS.md`). |
| Auth | Better Auth 1.7.16 (`better-auth/minimal`), email + password, Cloudflare Turnstile | Email verification intentionally disabled (ADR 0006). |
| Data | Neon PostgreSQL via `@neondatabase/serverless` (HTTP), Drizzle ORM 0.45 | Many services use raw `neon` tagged SQL, not only Drizzle. |
| Cache / limits | Upstash Redis (REST) + `@upstash/ratelimit`; PostgreSQL limiter in protected Preview | Redis is prohibited outside Production. |
| Realtime | Redis Streams read over TLS TCP (`ioredis`), WebSocket via `@vercel/functions` `experimental_upgradeWebSocket` | Production only; off in Development and Preview. |
| Media / email | Private Vercel Blob (avatars, processed by `sharp`), Resend (password reset only) | |
| Delivery | Vercel (`fra1`, git deployments disabled), GitHub Actions quality workflow | Daily cron `/api/cron/maintenance`. |

## Routes

| Group | Routes |
| --- | --- |
| Public | `/`, `/privacy` |
| Auth | `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/recover-with-code` |
| Account state | `/pending-approval`, `/account-rejected`, `/account-suspended` |
| Member (ACTIVE) | `/dashboard`, `/members`, `/members/[id]`, `/messages`, `/notifications`, `/profile`, `/moderation`, `/account-privacy`, `/account-recovery`, `/install` |
| Admin | `/admin`, `/admin/accounts`, `/admin/accounts/[id]`, `/admin/audit`, `/admin/analytics` (overview page lives in `src/app/admin/`, sub-pages in `src/app/(app)/admin/`) |
| API | `/api/auth/[...all]`, `/api/avatar`, `/api/avatar/[id]`, `/api/ws`, `/api/privacy-data`, `/api/recovery-code`, `/api/cron/maintenance` |

Navigation (`src/components/layout/member-shell.tsx`): Overview, Directory, Messages, Notifications, My profile, Administration (admins), Safety & reports, Privacy & security, Install app, Recovery code (eligible members).

## Database model (as applied by migrations 0000–0008)

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `user`, `session`, `account`, `verification` | Better Auth identity, sessions, credentials, reset tokens | `user.email` unique; sessions cascade on user delete |
| `application_user_state` | Access status (`UNVERIFIED`, `PENDING_APPROVAL`, `ACTIVE`, `REJECTED`, `SUSPENDED`) and role (`MEMBER`, `ADMIN`) | PK = user id; indexes on status, role |
| `audit_logs` | Privileged actions | Indexed by actor, target, time; 365-day retention policy in maintenance |
| `profiles` | One flat row per member | `display_name`, `program`, `graduation_year`, `bio`, `job_title`, `company`, `location`, `skills` (free text, 240 chars), `mentorship` (`open`/`seeking`/`unavailable`), `avatar_url`; unused legacy `department` columns retained |
| `moderation_reviewers` | Users granted report-review capability | Separate from ADMIN role |
| `message_reports` | Reports on messages | One report per reporter/message; category and status CHECKs |
| `conversations` | Direct conversations only | Canonical `low_user_id < high_user_id`, unique pair |
| `conversation_members` | Two participants + read cursor | PK (conversation, user) |
| `messages` | Durable messages | Sender must be a member (composite FK); body 1–2000 chars; idempotency on client UUID; `sequence` cursor; reply FK within the same conversation; one `sender_reaction` and one `peer_reaction` |

The `OWNER` role is not stored: it is the user id pinned in `IMS_OWNER_USER_ID`.

## Existing functionality worth preserving

- Server-side identity: actor ids always come from the Better Auth session, never from the client.
- Every member query and mutation re-checks `ACTIVE`; message SQL re-checks both participants' status and membership inside the write.
- Idempotent message sends (client UUID), durable-first delivery, bounded keyset pagination everywhere.
- Rate limits per action with explicit fail-open (`allow`) or fail-closed (`deny`) policies.
- Avatar pipeline: size and pixel limits, magic-byte checks, re-encode to 512×512 WebP, private Blob, authorized read endpoint.
- Audited admin transitions; owner protection; moderator capability excludes message bodies.
- Privacy: bounded self-export, password-confirmed deletion request, single-use recovery codes.
- Security headers (`nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, Referrer-Policy, Permissions-Policy).

## Tests and quality gate

There is no unit-test framework and no `npm test` script. Quality is enforced by custom scripts in `tools/` (structural assertions, mocked module tests, typed tests run with `tsx`) orchestrated by `tools/ci/validate.cjs`, followed by `tsc --noEmit` and ESLint with zero warnings. There are no browser/E2E tests.

Actual result of `node tools/ci/validate.cjs` on 2026-11-30, run on branch `ui-simplify-overview` with uncommitted changes:

- Migration integrity and all structural suites up to `test-member-directory-name-search`: **PASS**.
- `Phase22 Offline`: **FAIL**. It asserts that the dashboard links to `/dashboard?snapshot=0`. That link was removed by the uncommitted dashboard simplification on this branch, not by the upstream code.
- The gate stops at the first failure, so the remaining mocked suites, the typed suites, TypeScript and ESLint did **not** run in that pass. TypeScript and ESLint were run separately on the edited files and passed.

## Local development reality

Out of the box the app cannot run locally against a plain PostgreSQL:

1. The `neon` HTTP driver is imported directly in about ten modules, so a local database needs a Neon HTTP proxy.
2. `drizzle-kit migrate` does not work against that local setup; migrations were applied with `psql`.
3. Authentication mutations fail closed in Development because no rate-limit backend is allowed.

To test locally, the working tree currently contains: a git-excluded `docker-compose.local.yml` and `local-db-preload.cjs`, a git-excluded `.local-admin.txt` with local test credentials, and an **uncommitted bypass in `src/server/redis/rate-limit.ts`** guarded by `NODE_ENV=development`, no `VERCEL_ENV`, and `IMS_LOCAL_DISABLE_RATE_LIMIT=true`. The bypass must not be committed as is.

## Localization

None. `<html lang="en">`, and every user-facing string is hard-coded English in components. There is no translation architecture to reuse.

## Correction to an earlier statement

Earlier in this session it was stated that `tools/collect-state.ps1` (used by `npm run state`) was missing. It is present; the first file listing was truncated.
