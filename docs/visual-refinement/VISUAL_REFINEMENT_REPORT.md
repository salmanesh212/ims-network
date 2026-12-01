# Visual refinement report

Date: 2026-12-01. Branch `ui-simplify-overview` of the fork. Nothing committed, pushed or deployed. Same IMS Network: colour tokens, dark theme, Geist, brand mark, sidebar, top bar, navigation and page structures are unchanged.

## Summary of improvements

| Area | Change |
| --- | --- |
| Accessibility | Fixed a site-wide WCAG 2.5.3 (label in name) defect: brand link, account link, search trigger, top avatar link and the directory table's "View profile" links now have accessible names that contain their visible text. Avatar initials are drawn as decorative generated content, so the avatar's accessible name stays "Avatar for …". axe: **4–7 serious violations per page → 0** on all 9 member pages |
| Shape | One radius scale: controls and tags `.375rem`, panels and cards `.4375rem` (the existing 7 px). The pill-shaped chips added in Milestones 1–4 now use the app's existing tag radius |
| Controls | Shared buttons and fields use the existing 44 px touch target (36 px inside directory cards); shadcn inputs inside the member workspace align to 40 px. Authentication pages are unchanged |
| States | Primary, outline and danger buttons have consistent hover, press, disabled and transition states; fields have hover, focus ring and invalid states; motion respects `prefers-reduced-motion` |
| Feedback | Success and error notices share one pattern with a coloured left accent |
| Directory | Card actions pinned to the bottom of equal-height cards; "This is you" no longer stretches; compact card buttons keep Connect/Save on one line; on mobile the filters collapse into a "Filters" disclosure (open automatically when filters are active), so results appear immediately; filter actions separated by a divider |
| Profile | No duplicated promotion when the verified badge already shows it; smaller avatar and full-width actions on mobile; details shown as a two-column grid on mobile |
| Code | All ~30 inline `style={{…}}` objects in the pages added in Milestones 1–4 replaced by small utility classes |
| Profile editor | **One form** replaces the original profile form and the professional details form: Identity, Studies, Career and Privacy in one panel with a single "Save profile" button. Both inputs are validated before anything is written, then the two existing services save them (no schema or service change). The duplicate "Public member preview" card is replaced by the existing "Preview as a member / as a connection" links. Removed the now unused `profile-form.tsx` and `profile/actions.ts` |
| Light theme | Reviewed with screenshots of every page (`screenshots/after-light/`); no defect specific to the light theme was found, and axe reports **0 violations** in light mode too |

Comparisons: `docs/visual-refinement/comparisons/*.png` (before | after; `desktop-directory-light.png` compares dark and light). Light-theme captures: `screenshots/after-light/` (`VISUAL_THEME=light`). Full captures: `screenshots/before/` and `screenshots/after/` (27 each, desktop 1440×900 and mobile 390×844).

## Components modified

| File | Change |
| --- | --- |
| `src/app/globals.css` | Appended a refinement layer (tokens for radius/height, button and field states, chips, notices, utilities, directory cards, filter disclosure, profile hero, mobile rules). No existing rule edited |
| `src/components/layout/member-shell.tsx` | Accessible names (title instead of overriding `aria-label`; top avatar wrapped as decorative) |
| `src/components/members/member-avatar.tsx` | Initials via `data-initials` + CSS generated content |
| `src/components/members/member-directory-table.tsx` | "View profile" accessible name starts with its visible text |
| `src/components/network/connection-controls.tsx` | Inline styles removed |
| `src/app/(app)/members/page.tsx` | Filter disclosure markup, utility classes |
| `src/app/(app)/members/[id]/page.tsx` | Hero avatar wrapper, no duplicate promotion chip, details grid |
| `src/app/(app)/network/page.tsx`, `communities/page.tsx`, `communities/[slug]/page.tsx`, `profile/professional-editor.tsx`, `admin/verifications/page.tsx` | Inline styles replaced by utility classes |

No server, database, authentication, routing or dependency change for the refinement itself (the only new development dependency is `@axe-core/playwright`, used by tests).

## Tools

See `CLAUDE_TOOLING.md`. Installed: the official `playwright` Claude Code plugin (project scope; MCP handshake verified, 25 tools; loads in a new session) and `@axe-core/playwright`. Used: Playwright Test with the installed Edge for scripted screenshots and E2E, axe-core for WCAG checks, the built-in browser for CSS inspection, the existing quality gate.

## Tests executed and results

| Check | Result |
| --- | --- |
| `node tools/ci/validate.cjs` (migrations, structural, mocked, typed, unit, TypeScript, ESLint) | **PASS**, 48 steps, 44 unit tests |
| Visual captures `tests/e2e/visual.spec.ts` (before and after) | 3/3 passed each time; **no horizontal overflow** on any page at 1440 or 390 px |
| axe WCAG 2.0/2.1 A+AA on 9 member pages | Before: 1 rule failing on every page (4–7 nodes). After: **0 violations in dark and in light** |
| E2E regression (`access.spec.ts` + `network.spec.ts`) | **14/14 passed** (6.4 min), including the new merged-profile-form test |
| `npm run build` | **Succeeded** |

## Issues found and fixed during the work

- Docker Desktop crashed at start-up because of stale Windows socket files; added `npm run local:docker` (moves them aside, restarts Docker).
- A verification E2E test hung on an ambiguous label; selectors now scoped to the verification section.
- After the first "after" capture, avatar initials were missing because the dev server still served the previous CSS; recaptured after the stylesheet reloaded and verified visually.

## Remaining issues

- Saving the merged profile form runs two updates in sequence (basic profile, then professional details); validation happens first, so invalid input never causes a partial save, but a database failure between the two updates could. The basic profile service's rate limit also applies.
- Full-page screenshots show the sidebar background ending at the first screen height; this is a capture artifact of the sticky sidebar, not visible in the browser.
- The `::details-content` rule that keeps filters expanded on wide screens needs a recent browser (Chromium 131+, Safari 18.4+, Firefox 143+); in older browsers the filters stay behind the "Filters" toggle on desktop too.
- Messaging styles have several layered overrides; left untouched to avoid regressions.

## Recommendations

1. Consolidate the layered "phase" blocks in `globals.css` and `messages.module.css` into one ordered stylesheet once a visual-regression baseline exists.
