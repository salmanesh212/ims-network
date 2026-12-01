# Visual action plan

Scope: refine, not redesign. Keep the IMS blue (`--primary #1260a7`, `--ims-link`, `--ims-bar`), the cool neutral surfaces, Geist, the flat bordered panels without shadows, the sidebar + top bar layout, the navigation order and every page structure. All changes are CSS or markup-level presentation; no schema, server, auth or product changes.

Priority = visual impact × user benefit ÷ (complexity × regression risk). Ranked from highest to lowest.

| # | Change | Why (audit evidence) | Impact | Risk | Status |
| --- | --- | --- | --- | --- | --- |
| P1 | **One radius scale** for controls and small surfaces: controls and tags `.375rem`, panels and cards `.4375rem` (7 px, the existing panel radius), dialogs `.625rem`. Replace the pill radius of the new chips with the tag radius already used by `.ims-skill-tags` | Radii vary between 5, 6, 7, 10 px and 999 px for similar elements; existing tags use `.35rem` | High | Low | Done |
| P2 | **One control height**: buttons, inputs and selects inside the workspace use the existing 2.75 rem touch target (`.ims-outline-button` already does); new `.ims-primary-button`, `.ims-danger-button` and `.ims-field` controls align to it | New buttons are ~30 px tall next to 44 px existing ones; filter inputs and buttons do not line up | High | Low | Done |
| P3 | **Complete interaction states** for the shared button classes: hover, active (1 px press, as `.ims-outline-button`), `:disabled` / `aria-disabled` (reduced opacity, no pointer), consistent 150 ms transitions; danger button hover tint; reduced motion respected (global rule already exists) | New buttons only change opacity on hover and have no disabled state | High | Low | Done |
| P4 | **Form fields**: `.ims-field` inputs get the same border token (`--input`), focus border in `--ring`, invalid state (`aria-invalid`, `:user-invalid`) in `--destructive`, placeholder in `--muted-foreground`, consistent label weight and spacing | Filter and editor fields look different from the shadcn `Input` used elsewhere | Medium | Low | Done |
| P5 | **Remove inline styles** from the pages added in Milestones 1–4 in favour of small utility classes (`.ims-list-top`, `.ims-row-between`, `.ims-panel-note`, `.ims-entry`, `.ims-clamp-3`, `.ims-grid-2`) | ~30 inline `style={{…}}` objects make spacing inconsistent and untestable | Medium | Low | Done |
| P6 | **Directory cards**: equal-height cards, avatar and name block aligned, secondary line clamped to two lines, chips in one row group, actions pinned to the card bottom; filter panel grouped with section labels and a sticky "Apply / Clear all" footer on desktop | Card heights and action positions vary with content | High | Medium | Done |
| P7 | **Profile page**: avatar keeps its size and gets the same 1 px border as panels, hero actions aligned to the top right and wrapping cleanly under the name on mobile, timeline dates aligned, skills chips grouped with consistent gaps, "Connect" disclosure styled as the primary button it already looks like | Hero action column and the `details` summary render unevenly | Medium | Medium | Done |
| P8 | **Flash messages and empty states**: success/error notices with an icon-free left accent in the existing success/destructive colours; empty states keep their text but get consistent padding | Notices are plain boxes; success and error differ only by text colour | Medium | Low | Done |
| P9 | **Dashboard**: keep structure; align metric cards' label/value rhythm, keep the compact-view link as a subtle toolbar line | Already reviewed earlier; only spacing nits remain | Low | Low | Kept (no change needed) |
| P10 | **Messaging**: no structural change. Only align the unread badge radius with the tag scale | The chat already has a refined, tested layout with many layered rules; changes carry regression risk | Low | Low | Done |
| P11 | **Mobile**: verify no horizontal overflow on every captured page at 390 px; filter panel stacks above results; hero and card actions wrap | Must be confirmed by screenshots | High | Low | Done |

## Not changing (kept as is)

- Colour palette, dark theme tokens and brand mark.
- Sidebar, top bar, command palette, navigation order and labels.
- Message bubbles, composer, receipts and realtime status.
- Authentication pages' structure and copy.
- shadcn/ui primitives in `src/components/ui/*` (shared by authentication and settings pages).

## Out of scope

New features, new dependencies for styling, typography changes, gradients, glass effects, decorative animation, database or server changes.
