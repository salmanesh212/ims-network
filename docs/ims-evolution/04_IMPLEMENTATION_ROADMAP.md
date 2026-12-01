# 04 — Implementation Roadmap

Each milestone ends with: changes and reasons, files, migrations, security implications, tests actually executed with results, known issues, and the next milestone. Work happens on feature branches of the fork; nothing is pushed or proposed upstream without the owner's approval.

## Decisions needed before Milestone 1

| # | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| D1 | Local development baseline | (a) keep the uncommitted workarounds; (b) make a supported local mode | **(b)**: one `db` entry point for all `neon` calls, Docker PostgreSQL + Neon HTTP proxy, a development-only rate-limit backend, seed script. Removes risk L1. |
| D2 | Test tooling | (a) keep only custom `tools/` scripts; (b) `node:test` via existing `tsx` (no new dependency); (c) Vitest | **(b)** for unit/integration, plus **Playwright** (new dev dependency, needs approval) for E2E against the local stack. |
| D3 | Localization | (a) stay English, document the gap; (b) introduce an i18n layer now | **(b) if French is a product goal**, otherwise (a). Cheaper before hundreds of new strings. |
| D4 | Who can start a conversation | (a) any ACTIVE member (today); (b) connections only; (c) connections, or the recipient allows it | **(c)**: preserves mentorship outreach while blocking unsolicited spam. |
| D5 | Email and academic verification | (a) keep ADR 0006 as is; (b) add email verification; (c) separate academic verification with admin review and optional institutional email | **(c)**, keeping admin approval; supersedes part of ADR 0006 through a new ADR. |
| D6 | Group creation | (a) admins only; (b) members request, admins approve | **(a)** first, (b) later. |
| D7 | Pending UI branch `ui-simplify-overview` | Keep, adjust, or drop | Restore the compact-view link (or update the test) before merging anything. |
| D8 | Upstream relationship | Fork only, or propose changes to `hicham-4r/ims-network` | Agree with the author first; several changes contradict existing ADRs. |

## Milestone 0.5 — Foundation (recommended, small)

- Resolve L1 and L2 (`03_SECURITY_REVIEW.md`).
- Supported local mode and seed data (D1).
- Test harness (D2) wired into `tools/ci/validate.cjs`.
- i18n decision (D3) implemented or documented.
- Exit: `validate.cjs` fully green; app runs locally with one command; seed creates admin, members, sample profiles.

## Milestone 1 — Profile foundation

- Migrations: profile columns, experiences, education, projects, certifications, skills + profile_skills, languages, links, cohorts (minimal, needed for `cohort_id`), member verification tables.
- Server: Zod schemas, ownership checks, per-user row limits, rate limits, visibility predicate, verification service and admin review UI.
- UI: profile header, timeline, skills, links, completion indicator, visibility settings, preview "as a member" / "as a connection".
- Backfill script: free-text `skills` → `profile_skills` (reviewed, idempotent).
- Tests: create/edit profile, add experience and skills, visibility changes, viewing another profile, private fields never in payloads, IDOR on experience ids.

## Milestone 2 — Advanced directory

- Indexes (`pg_trgm`, B-tree, partial), structured filters, sorting, filter chips, clear-all, member cards, quick preview, saved members, recently joined.
- Visibility and block predicates in SQL; directory DTO allow-list.
- Tests: each filter, combined filters, reset, cursor tampering, hidden profiles not leaked, query plans checked on seeded data.

## Milestone 3 — Connections and messaging

- Migrations: `connections`, `user_blocks`; optional `notifications`.
- Services: request/accept/decline/cancel/remove, block/unblock, transition validation in SQL, D4 rule in conversation open and message send.
- UI: connection state everywhere (directory, profile, messages), requests inbox, block and report actions.
- Tests: full state machine, duplicates, self-requests, blocked users cannot request or message, unread and membership checks, rate limits.

## Milestone 4 — Promotions and communities

- Migrations: `groups`, `group_memberships`, `group_posts`, content reports.
- Services: create (admins), join/leave/request, roles, posts, announcements, events, moderation, ownership transfer, archival; cohort group eligibility from verified academic records.
- UI: Communities navigation entry, group directory and search, group page, member list, moderation tools.
- Tests: join/leave, private group access denied without membership, moderator actions, no access to direct messages, abusive creation limits.

## Milestone 5 — Security hardening

- Full review of new and existing modules (including those not reviewed in Milestone 0), CSP nonces, password policy, deletion procedure, authorization test matrix (IDOR, role escalation, unauthorized API calls), dependency review, privacy notice and processing register update.

## Proposed navigation (after Milestone 4)

Home, Directory, Communities, Messages, My Profile in the primary navigation; Notifications as the header bell (already present); Administration, Safety & reports, Privacy & security and Install app in the secondary section.

## Risks

- Neon HTTP driver does not support interactive transactions; multi-statement consistency must use single SQL statements with CTEs (as the existing code does) or `neon` transaction batches.
- Free-tier budgets (Neon, Upstash, Vercel) constrain realtime and search features.
- Diverging from upstream ADRs makes later merges with `hicham-4r/ims-network` harder.
