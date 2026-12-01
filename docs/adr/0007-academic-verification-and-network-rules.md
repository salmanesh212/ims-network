# ADR 0007 — Academic Verification, Visibility and Messaging Rules

## Status

Proposed in the fork `salmanesh212/ims-network`, 2026-12-01. Complements ADR 0006; it does not change admin approval as the access gate. Needs the upstream maintainer's agreement before any upstream proposal.

## Context

ADR 0006 removed email verification: account approval is the only gate, and nothing records whether a member is really an IMS student or graduate, or which promotion they belong to. Promotion communities, professional search and messaging need a trustworthy academic signal and member-controlled privacy.

## Decision

1. **Academic verification is separate from account approval.** A new `member_verifications` record holds `UNVERIFIED`, `PENDING`, `VERIFIED_STUDENT`, `VERIFIED_GRADUATE` or `REJECTED`. Members submit a request with evidence text; only an administrator decision changes it to a verified state. Self-declared status, promotion or graduation year never grant verification. Administrators cannot review their own request. Every decision is written to `audit_logs` in the same SQL statement.
2. **Promotion groups require a verified promotion.** A member joins a `COHORT` group only if their verified promotion equals the group's promotion.
3. **Profile visibility is member-controlled:** whole profile (`MEMBERS`, `CONNECTIONS`, `HIDDEN`), links (`MEMBERS`, `CONNECTIONS`, `PRIVATE`) and who may start a conversation (`MEMBERS`, `CONNECTIONS`). Platform administrators can open any profile for account review but get no extra access to links and are not shown hidden profiles in the directory.
4. **Connections** are one row per canonical member pair; every transition is a single conditional SQL statement. **Blocks** apply in both directions: they remove connections and saved entries, hide both members from each other, and stop new conversations and messages.
5. **New conversations** need the recipient's permission (decision D4); existing conversations keep working unless a block exists.
6. **Only platform administrators create groups** for now (decision D6). Group roles never grant platform rights or access to direct messages.

## Consequences

- Email verification stays absent (ADR 0006 unchanged); verification evidence is reviewed out of band.
- A member who resubmits a verification request loses the verified state until the new request is reviewed; existing group memberships are kept.
- Deleting a group owner's account cascades their membership and leaves the group without an owner until an administrator archives it or reassigns it in the database. A tool for this is future work.
