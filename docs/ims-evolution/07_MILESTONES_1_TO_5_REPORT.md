# 07 — Milestones 1 to 5 Report

Date: 2026-12-01. Branch `ui-simplify-overview` of the fork. Nothing committed or pushed. Localization decision D3 is still open, so all new strings are English like the existing app.

## Summary

| Milestone | Delivered |
| --- | --- |
| 1 — Profiles | Professional profile fields, timeline entries (experience, internship, PFE, education, project, certification), structured technical/soft skills, languages, links, visibility settings, owner previews, verification requests and admin review, promotions (cohorts) |
| 2 — Directory | SQL search with 15 filters, sorting, pagination, active filter chips, member cards, connection status and saved state on cards, saved members, recently joined, trigram indexes |
| 3 — Network & messaging | Connection requests with note, accept, decline, cancel, remove, crossing-request auto-accept, blocking/unblocking, "My network" page, message permission, block enforcement on conversation open and message send |
| 4 — Communities | Promotion and interest groups, public/private, join/request/leave, roles (owner, admin, moderator, member), approvals, role changes, removal/ban, ownership transfer, archiving, discussions, announcements, events, post reports and moderation |
| 5 — Hardening | Review below; personal-data export extended to the new data; `Referrer-Policy` fix; authorization covered by unit and end-to-end tests |

## Database changes

All migrations are additive and recorded in `tools/ci/migration-baseline.json`.

| Migration | Contents | Notes |
| --- | --- | --- |
| `0009_professional_profiles_v2` | 14 `profiles` columns with CHECKs; `cohorts`, `profile_entries`, `skills`, `profile_skills`, `profile_languages`, `profile_links`, `member_verifications` | Backfills free-text `profiles.skills` into `skills`/`profile_skills` with deterministic ids `sk_` + md5(name key). The legacy text column is kept and synchronized |
| `0010_networking` | `connections` (canonical pair, CHECKs on order, requester and status), `user_blocks`, `saved_members`; `pg_trgm` extension and trigram indexes on name, company, job title, location, industry and skill keys; partial index on recently approved members | `CREATE EXTENSION pg_trgm` requires the extension to be allowed (supported by Neon) |
| `0011_communities` | `groups` (slug, one group per promotion), `group_memberships` (one owner per group via partial unique index), `group_posts` (soft delete), `group_post_reports` | |

Every new table references `user` with `ON DELETE CASCADE`, except audit-style columns (`created_by`, `reviewed_by`, `deleted_by`), which use `SET NULL`. Rollback: the migrations only add objects; dropping the new tables and columns restores the previous schema, after a data export if needed.

## Architecture of the new code

| Area | Files |
| --- | --- |
| Pure rules (unit-tested) | `src/server/network/policy-core.ts`, `src/server/profile/professional-validation.ts` |
| Data access | `src/server/db/sql.ts` (single tagged-template client), `src/server/db/network-schema.ts` |
| Services | `src/server/profile/professional.ts`, `src/server/profile/verification.ts`, `src/server/network/{relations,connections,messaging-gate}.ts`, `src/server/directory/search.ts`, `src/server/communities/service.ts` |
| Form actions | `src/server/ui/action.ts` (fixed internal redirect paths, flash cookie), actions next to each page |
| Pages | `/profile` (editor), `/members`, `/members/[id]`, `/network`, `/communities`, `/communities/[slug]`, `/admin/verifications` |
| Navigation | "My network" and "Communities" in the member sidebar; "Verification" in the admin tabs |

## Security review (Milestone 5)

Verified in the new code:

- Actor identity always comes from the session; every service calls `requireActiveMember` / `requireActiveMemberPage` / `requireAdmin` first.
- IDOR: entry updates and deletes include `user_id` in the `WHERE` clause; group actions re-derive the actor's membership in SQL and check the target's membership in the same group; post deletion requires authorship or a moderator role in that group.
- Visibility and blocks are SQL predicates in directory, recently-joined, profile and group member queries; directory results select an explicit column list without email, links or settings.
- Links and entry URLs: `https://` only, no embedded credentials, provider host checks for LinkedIn and GitHub, database CHECKs as a second layer, rendered with `rel="noopener noreferrer nofollow"`.
- No raw SQL concatenation: all values are bound parameters (nested `neon` fragments are also parameterized).
- New per-member rate limits (fail closed): profile edits, connection requests, network actions, verification requests, group creation, joins, posts, moderation and reports.
- Redirects after actions go to fixed internal paths built from validated ids or slugs (no open redirect).
- Feedback messages are stored in an HttpOnly, 15-second cookie set by server code, never read from the URL.
- Audit log: verification decisions (atomic with the decision), promotion creation, group creation, role changes, removals and bans, ownership transfer, archiving, post removal by moderators, join-request reviews.

Fixed during this milestone:

| Issue | Fix |
| --- | --- |
| The personal-data export (right of access) did not include the new data | `exportOwnData` adds a `network` section on the first page, after the existing session and ACTIVE checks; other members appear by id only |
| `Referrer-Policy: no-referrer` made browsers send `Origin: null` on native form POSTs, so Next.js rejected Server Actions submitted before hydration | Changed to `same-origin` in `next.config.ts`; no referrer is sent to other sites |
| Wrong column name in the group join-request query (`joined_at`) broke group pages for moderators | Fixed (`created_at`); found by the end-to-end suite |

Remaining findings and accepted limitations:

| ID | Severity | Item |
| --- | --- | --- |
| R1 | Low | A block check before sending a message is a separate query from the insert; a block created in the same instant may let one message through |
| R2 | Low | Group staff (owner, admins, moderators) appear in a group's member list even if their profile is hidden, so members know who moderates; group post authors are shown to group readers |
| R3 | Low | Deleting a group owner's account leaves the group without an owner (see ADR 0007) |
| R4 | Low | Script CSP is still report-only with `'unsafe-inline'` (pre-existing S4); password policy is still length ≥ 8 (S6) |
| R5 | Info | Group pages use `notFound()` inside a streamed `Suspense` boundary: unknown or forbidden pages render the not-found UI with HTTP status 200. No protected content is sent |
| R6 | Info | Attachments, group chat, message search and event RSVPs are deferred (see `02_TARGET_ARCHITECTURE.md`) |
| R7 | Info | `npm audit`: 14 moderate advisories in development tooling only (drizzle-kit, ESLint, shadcn); no high or critical |

## Tests executed and actual results

| Check | Result |
| --- | --- |
| `npm test` (unit, `node:test`) | **44 passed, 0 failed**: visibility rules, connection state machine, group permissions, validation (URLs, skills, dates, links, settings, verification, promotions), rate-limit cores |
| `node tools/ci/validate.cjs` | **PASS**, 48 steps (structural, mocked, typed, unit, TypeScript, ESLint) |
| `npm run build` | **Succeeded** |
| Playwright `tests/e2e/network.spec.ts` (local stack, Edge) | 7 of 9 tests **passed** on their last run: profile building, connections-only profiles hidden from search, combined directory filters, connection request/accept/remove, blocking, message permission, communities (join, private request and approval, promotion refusal, no announcements for members). **Not yet run after the last fixes:** "verification unlocks the promotion group" and "members cannot reach administration screens or hidden profiles", because Docker Desktop stopped during the run |
| Playwright `tests/e2e/access.spec.ts` | Passed in Milestone 0.5; not re-run since |

Two existing tests had hard-coded counts that the new features legitimately change; they now check the real invariant instead: `Test-Phase22-Expansion.cjs` (migration count is governed by the reviewed baseline) and `test-phase24-dedicated-redis.ts` (every Redis limiter has a Preview equivalent, instead of "exactly 21 kinds").

## Known issues

- The end-to-end suite is slow against `next dev` (10–16 s per server action locally); timeouts were raised accordingly.
- Production deployment would need the three migrations applied, `pg_trgm` allowed, and Preview/Redis limits reviewed for the nine new rate-limit kinds.
- Localization (D3) and an upstream proposal (D8) are still undecided.

## Recommended next steps

1. Start Docker Desktop and re-run the full end-to-end suite (`npm run test:e2e`).
2. Commit this work in reviewable commits (foundation, profiles, directory, network, communities, hardening).
3. Decide D3; then consider attachments, notifications for connections and group activity, and an owner-reassignment tool.
