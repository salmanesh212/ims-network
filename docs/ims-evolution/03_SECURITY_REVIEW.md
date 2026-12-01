# 03 — Security and Privacy Review (Milestone 0)

Scope: static review of the files listed in `00_CURRENT_STATE.md`, plus `npm audit`. No penetration testing, no live Production access, no review of Better Auth internals. Severity is the reviewer's estimate for this application's context.

## Strengths verified in code

- Identity always from the Better Auth session; no route accepts a user id as the actor.
- ACTIVE status re-checked on page loads (`requireActiveMemberPage`), server actions and services (`requireActiveMember`), WebSocket access (`checkSocketSessionAccess` checks status and session expiry).
- Message writes check conversation membership and both participants' ACTIVE status inside the SQL statement, with `FOR UPDATE` on the conversation; a composite FK guarantees the sender is a member. Guessing a conversation id gives nothing.
- Reports: the reporter must be a participant; reviewers never see message bodies and cannot review their own reports or reports against their own messages.
- SQL is parameterized (Drizzle builders or `neon` tagged templates). No `sql.raw`, `.unsafe(` or `dangerouslySetInnerHTML` found in `src`.
- Avatar uploads: 2 MB and pixel limits, magic-byte checks, re-encoded by `sharp` to WebP, private storage, authorized read endpoint.
- Auth: cookie cache disabled; sessions revoked on password change and reset; reset limited to previously verified emails; generic sign-up responses; Turnstile; per-action rate limits; origin checks on auth POSTs and on the WebSocket upgrade.
- Cron endpoint guarded by `CRON_SECRET`; audit retention bounded (365 days).
- Owner role pinned by environment, not stored; role changes audited.

## Findings

| ID | Severity | Finding | Recommendation | Milestone |
| --- | --- | --- | --- | --- |
| S1 | Medium | No blocking. Any ACTIVE member can open a conversation with any other ACTIVE member; the only recourse is reporting. | `user_blocks` enforced in conversation open, message send, directory and profile queries. | 3 |
| S2 | Medium | No profile visibility controls. Every ACTIVE member can read every ACTIVE member's full profile (bio, company, location, skills). | Visibility model enforced in SQL; directory-safe DTOs. | 1–2 |
| S3 | Medium | Email ownership is never proven (ADR 0006). An applicant can register with someone else's address; approval relies entirely on out-of-band checks. New members cannot use email reset because their email is unverified. | Optional email verification before admin review, or the separate academic verification flow. Owner decision, conflicts with ADR 0006. | 1 (verification) |
| S4 | Low | Script CSP is report-only and allows `'unsafe-inline'`. React escaping is the main XSS defense. | Nonce-based CSP once Cache Components compatibility is confirmed. | 5 |
| S5 | Low | Directory search uses `lower(column) LIKE 'x%'` on company, job title, location and skills without supporting indexes; the search limiter fails open (`allow`) when unavailable. Cost risk grows with members. | Trigram/B-tree indexes and structured filters. | 2 |
| S6 | Low | Password policy is length ≥ 8 only (Better Auth default); no breached-password check. | Raise minimum or add a breached-password check (would add an external call; owner decision). | 5 |
| S7 | Low | Account deletion is a recorded request, processed manually. Law 09-08 rights still need a defined response time. | Document processing procedure; consider an admin deletion tool. | 5 |
| S8 | Info | Admin account pages display member emails. Expected for approval work; must stay admin-only. | Keep; add to authorization tests. | 5 |
| S9 | Info | Dependency audit: 4 moderate advisories, all in the `esbuild` → `@esbuild-kit/*` → `drizzle-kit` chain (GHSA-67mh-4wv8-2f99, development server only). No high or critical advisories reported. `npm audit fix --force` would downgrade `drizzle-kit` (breaking). | Do not force-fix; track an upstream `drizzle-kit` update. | ongoing |

## Issues introduced in this fork (must be resolved before any commit or PR)

| ID | Severity | Issue |
| --- | --- | --- |
| L1 | High if committed | Uncommitted development bypass of all rate limits in `src/server/redis/rate-limit.ts`. Guarded by `NODE_ENV=development`, absence of `VERCEL_ENV`, and an explicit flag, but it must not be committed as is. Replace with a proper development rate-limit backend. |
| L2 | — | Uncommitted dashboard change removes the `/dashboard?snapshot=0` link; `tools/ci/Test-Phase22-Offline.cjs` fails. Either restore the link or update the test with the owner's agreement. |

Local test credentials live in git-excluded `.local-admin.txt` and work only against the local database.

## Not reviewed yet

Realtime relay internals beyond entry points; every admin and owner action; the PWA service worker; `/api/privacy-data` and `/api/recovery-code` handlers in detail; client-side code beyond the files edited. Milestone 5 covers these.

## Moroccan personal-data protection (Law 09-08, CNDP)

Summary from general knowledge, **not legal advice and not verified against current CNDP guidance**. A qualified review is required before any compliance claim.

- Law 09-08 (2009) protects individuals' personal data processing; the CNDP supervises it.
- Processing generally requires prior declaration to the CNDP, or authorization for certain sensitive processing.
- Data subjects have rights of information, access, rectification and opposition.
- Transfers outside Morocco to countries without adequate protection generally require CNDP authorization or a legal basis.

### Data processing inventory (from code)

| Data | Purpose | Who can access | Storage / processor |
| --- | --- | --- | --- |
| Name, email, password hash | Account, sign-in | Member (own); admins (name, email) | Neon PostgreSQL (region not documented in the repo) |
| Sessions, IP address, user agent | Session security | System | Neon |
| Profile fields, avatar | Networking | All ACTIVE members (no visibility controls yet) | Neon; avatars in Vercel Blob |
| Messages, read/delivery state, reactions | Private messaging | Participants; reviewers see report metadata only | Neon; transient notices in Upstash Redis (Production) |
| Reports, audit logs | Moderation, accountability | Reviewers, admins | Neon; audit kept 365 days |
| Email address for reset | Password reset | System | Resend |
| Turnstile challenge data | Abuse prevention | System | Cloudflare |
| Hosting, request logs | Delivery | System | Vercel (`fra1` compute) |

Vercel, Resend, Cloudflare, Upstash and Neon are foreign providers, so international transfers occur. Retention: audit logs 365 days; other data retained until deletion, with no documented retention period for messages or profiles. User rights: export exists; deletion by request. Actions: confirm Neon and Upstash regions, write a processing register and a privacy notice that lists the providers, and seek a legal review before launch claims.
