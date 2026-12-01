# Visual audit

Based on the stylesheet (`src/app/globals.css`, `messages.module.css`), the components, and screenshots of the running local app (seeded data, light theme) in `docs/visual-refinement/screenshots/before/` at 1440×900 and 390×844. Pages listed in "Pages captured" were actually rendered; nothing else was assumed.

## 1. Current visual identity

- **Colour:** one accent, IMS blue (`--primary #1260a7`, links `#175fa0`, bars `#377fb9`) on cool neutral surfaces (`#f7f8fa` background, white cards, `#dce0e5` borders). A complete dark theme mirrors it.
- **Type:** Geist Sans, 14 px base, tight negative letter-spacing on headings (650 weight), 12–13 px secondary text, tabular numbers for metrics.
- **Shape:** flat bordered panels, no shadows, small radii (≈6–7 px), a skewed bar brand mark.
- **Layout:** fixed left sidebar (collapsible), top bar with command-palette search and theme selector, centered content up to 107.5 rem; container queries for dense tables.
- **Tone:** a quiet, dense professional workspace; 44 px touch targets, explicit focus outlines, reduced-motion support.

## 2. Strengths to keep

- Coherent token layer with light and dark values; sufficient text contrast on the main surfaces.
- Consistent sidebar, top bar and admin tab patterns; clear current-page state.
- Accessible foundations: skip link, focus-visible outline, 44 px targets, reduced-motion override, semantic landmarks.
- Messaging is the most refined surface (grouped bubbles, receipts, compact timestamps, mobile one-pane mode).

## 3. Inconsistencies (from code)

| Area | Observation |
| --- | --- |
| Radii | 5 px (outline button), 6 px (nav, icon buttons), 7 px (panels), .35–.4 rem (tags), .625 rem (dialogs, chat shell), 999 px (chips added in Milestones 1–4) |
| Control height | Existing outline buttons and top-bar controls 44 px; buttons and inputs added in Milestones 1–4 ≈30–34 px |
| Button states | `.ims-outline-button` has hover/active; `.ims-primary-button` only changes opacity; `.ims-danger-button` has no hover; none has a disabled style |
| Form fields | shadcn `Input` (h-8, rounded-lg) on authentication pages vs `.ims-field` inputs vs raw inputs in admin pages |
| Inline styles | About 30 `style={{…}}` objects in pages added in Milestones 1–4 (spacing and alignment one-offs) |
| Feedback | Flash notices differ only by text colour; no shared notice pattern with the existing alerts |
| Layering | Several later "phase" blocks override earlier rules (`.bubble` defined five times); works, but makes changes risky — messaging is therefore left structurally untouched |

## 4. Problems by page (from the "before" screenshots)

Pages captured at 1440×900 and 390×844: landing, sign-in, sign-up, dashboard, directory, member profile, profile editor, network, messages, communities, a group page, privacy settings; admin overview, accounts and verification at desktop size. The app opens in its default **dark** theme (next-themes default), so the screenshots are dark even though the browser asked for light.

| Page | Problems found |
| --- | --- |
| All member pages | axe `label-content-name-mismatch` (serious, WCAG 2.5.3): brand link, account link, search trigger and top avatar link had accessible names that did not contain their visible text (4 nodes on every page, 7 on the dashboard with the directory table's "View profile" links). No horizontal overflow on any page at 390 px |
| Directory (desktop) | Card actions float at different heights depending on content; "This is you" stretched as a full-width pill; on Youssef's card the Save button wrapped alone; buttons 32 px next to 44 px controls; filter panel sticky although taller than the viewport |
| Directory (mobile) | About 15 filter fields appear **before** any result, pushing members two screens down |
| Member profile | The promotion appears twice (verified badge and promotion chip); on mobile the 96 px avatar and the action column squeeze the name into two lines and the actions into a narrow column; details listed in one long column |
| Profile editor | Two input systems side by side (shadcn inputs ≈32 px in the original form, taller editor fields below); otherwise readable |
| Group page | Correct structure; post form and members list fine; buttons smaller than surrounding inputs |
| Messages, dashboard, admin, auth pages | No visual defect worth the regression risk |

## 5. Recommended refinements and priorities

See `VISUAL_ACTION_PLAN.md` (P1–P11), plus two findings from the screenshots: the label-in-name accessibility defect (high priority, low risk) and the mobile directory filter order (high impact).

## 6. Components that stay untouched

Colour tokens and dark theme, brand mark, sidebar/top bar/command palette layout and navigation order, message bubbles and composer, authentication page structure, shadcn primitives in `src/components/ui/*` (only their height inside the member workspace is aligned through CSS).
