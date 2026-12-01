# 01 — Product Gap Analysis

Compares the current implementation (see `00_CURRENT_STATE.md`) with the five requested priorities. "Exists" means verified in code; "Partial" means a simpler form exists; "Missing" means no code or schema supports it.

## Priority A — Professional profiles

| Requirement | Status | Evidence / note |
| --- | --- | --- |
| Name, photo, bio, location | Exists | `profiles` columns; avatar pipeline |
| Professional headline | Missing | `job_title` only |
| Contact preferences | Missing | |
| Academic status (student/graduate) | Missing | Product is scoped to alumni only |
| Promotion/cohort, enrollment year | Missing | Only `graduation_year`; `program` is free text |
| Academic projects, education history | Missing | |
| Current position, company | Exists (flat) | `job_title`, `company` |
| Industry, professional status | Missing | |
| Experiences, internships, certifications | Missing | No history; single current job |
| Skills (technical/soft), languages | Partial | `skills` is one 240-char free-text field |
| LinkedIn/GitHub/portfolio links | Missing | |
| Career availability flags | Partial | `mentorship` only (`open`/`seeking`/`unavailable`) |
| Completion indicator | Partial | Dashboard counts 4 basic fields |
| Visibility settings, viewing permissions | Missing | Every ACTIVE member sees every ACTIVE profile in full |
| Verified member status | Missing | Account approval exists, academic verification does not |
| Public/internal preview | Missing | |
| Student → graduate on same account | Missing | No academic status to transition |

Main gap: the profile is one flat row. Experiences, education, projects, skills, languages and links need structured, normalized storage.

## Priority B — Advanced directory

| Requirement | Status | Evidence / note |
| --- | --- | --- |
| Search by name | Exists | Prefix match on name and on later name words |
| Graduation year | Exists | Exact filter |
| Company, job title, location, skills | Partial | Same single box, prefix `LIKE` on `lower(...)`, no dedicated filters |
| Promotion, enrollment year, industry, status, country | Missing | No data to filter on |
| Mentorship availability | Exists | Filter |
| Internship/employment availability | Missing | No data |
| Multiple combined filters | Partial | q + year + mentorship only |
| Sorting | Missing | Fixed alphabetical order |
| Pagination | Exists | Keyset cursor, 12 per page |
| Clear filters, active filter chips | Partial / unverified | Not reviewed in UI detail |
| Member cards, quick preview | Partial | Table/list layout |
| Connection status | Missing | No connections |
| Favorites / saved members | Missing | |
| Recently joined | Missing | |
| Server-side, privacy-safe search | Exists (server-side) | No visibility model yet, so "privacy-safe" only means ACTIVE-only and no email in results |
| Efficient indexes | Partial | `lower(company)` etc. predicates have no supporting index |

## Priority C — Promotions and communities

Entirely missing: no cohort entity, groups, memberships, group roles, posts, announcements, events or group moderation. The data model cannot represent a promotion beyond a graduation year.

## Priority D — Networking and messaging

| Requirement | Status | Evidence / note |
| --- | --- | --- |
| Connection requests and lifecycle | Missing | |
| Block users | Missing | No block table; any ACTIVE member can DM any ACTIVE member |
| One-to-one conversations | Exists | Canonical pair, membership FK |
| Group conversations | Missing | Schema hard-codes exactly two participants |
| History + pagination | Exists | Sequence cursor, bounded reads |
| Unread counters, read state | Exists | Read cursor per member |
| Delivered state | Exists | Browser acknowledgment |
| Realtime | Exists (Production only) | Redis Streams relay + WebSocket |
| Replies, reactions | Exists | One reaction per side per message |
| Message search | Missing | |
| Attachments | Missing | |
| Conversation list and sorting | Exists | Inbox store |
| Notifications | Partial | Incoming-message history only |
| Report | Exists | Message reports with reviewer queue |
| Directory → profile → connect → message flow | Partial | Directory → profile → "start chat" exists without a connect step |

## Priority E — Security and privacy

| Requirement | Status | Evidence / note |
| --- | --- | --- |
| Session security | Exists | HttpOnly sessions, cookie cache disabled, revocation on password change |
| Email verification | Removed by design | ADR 0006 |
| Member verification workflow | Missing | Only account approval |
| Roles | Partial | MEMBER/ADMIN + moderator capability + pinned OWNER; no academic statuses |
| Server-side authorization | Exists | Consistent ACTIVE checks; SQL-level membership checks |
| Profile visibility, contact visibility | Missing | |
| Blocking | Missing | |
| Account deletion | Partial | Request recorded; manual processing |
| Data export | Exists | |
| CSP | Partial | Script CSP is report-only with `unsafe-inline` |
| Law 09-08 documentation | Partial | `/privacy` disclosure exists; no processing register; see `03_SECURITY_REVIEW.md` |

## Cross-cutting gaps

- **Localization:** none; French/Arabic would need an i18n layer before strings multiply.
- **Testing:** no unit framework, no E2E; custom scripts are strong on structure but hard to extend.
- **Local development:** not runnable locally without workarounds (see `00_CURRENT_STATE.md`).
- **Documentation:** about forty phase-log documents; `docs/data-model.md` is partly outdated.
