# Claude Code tooling for the visual refinement

Inventory and setup done on 2026-12-01 in Claude Code 2.1.221 (desktop app, Windows 11). Every tool listed as "verified" was actually exercised; nothing here contains secrets.

## Reused (already available)

| Tool | Source | Free | Use in this project | Verified |
| --- | --- | --- | --- | --- |
| `frontend-design` plugin 1.1.1 | Official marketplace `claude-plugins-official`, user scope (installed before this project) | Yes | Guidance for intentional, non-templated UI decisions | Listed in `~/.claude/plugins/installed_plugins.json` |
| `design` plugin (skills: design-critique, accessibility-review, design-system, ux-copy) | claude.ai account plugin | Yes | Critique and WCAG 2.1 AA review checklists | Listed by the plugin inventory |
| `impeccable` skill | Available skill | Yes | Polish/audit checklist for spacing, states, hierarchy | Listed in the session skills |
| Built-in browser pane | Claude desktop app | Yes | Manual inspection and screenshots of the local app | Used throughout this session |
| Playwright Test 1.65 (`@playwright/test`) | npm, Microsoft, dev dependency added in Milestone 0.5 | Yes | Scripted screenshots at several viewports, E2E regression tests, using the installed Edge (no browser download) | E2E suites executed earlier in this session |
| `node:test` + `tsx`, TypeScript, ESLint, `tools/ci/validate.cjs` | Project | Yes | Type, lint and regression gate | Gate passed earlier in this session |

## Installed for this project

| Tool | Source | Scope | Free | Use | Verification |
| --- | --- | --- | --- | --- | --- |
| `playwright` plugin (Playwright MCP server) | Official marketplace `claude-plugins-official` (`external_plugins/playwright`, author Microsoft); runs `npx @playwright/mcp@latest` | **Project** (`.claude/settings.json` → `enabledPlugins`), so the user's global configuration is unchanged | Yes (Apache-2.0) | Browser automation, screenshots and responsive checks from Claude in future sessions | `claude plugin install … --scope project` succeeded; a JSON-RPC `initialize` + `tools/list` handshake against `@playwright/mcp` returned server "Playwright 1.66.0-alpha-2026-11-18" with **25 tools**. The server is loaded by Claude Code at session start, so it is not available inside the session that installed it |
| `@axe-core/playwright` 4.14.1 | npm, Deque Systems | Dev dependency | Yes (MPL-2.0) | Automated WCAG checks on rendered pages inside Playwright tests | Installed; exercised by `tests/e2e/visual.spec.ts` (see the refinement report) |

## Considered and not installed

| Tool | Reason |
| --- | --- |
| `typescript-lsp` plugin | Needs a global `typescript-language-server` binary (global system change); `tsc --noEmit` already covers type checking |
| `context7`, `serena`, `github`, `gitlab` and similar MCP servers | Not needed for a CSS/component refinement; `github` would need account authorization, and the brief forbids remote changes |
| Figma, Canva, Adobe, Notion, Slack, Linear connectors | Present in the session but need account sign-in or are unrelated; the design source of truth is the code |
| Visual-regression SaaS (Chromatic, Percy, Applitools) | Paid or account-based; Playwright screenshots stored locally are used instead |
| Lighthouse CI | Would download Chrome tooling and is oriented to deployed URLs; performance is out of scope for this refinement |

## How the tools are used

1. Playwright captures "before" and "after" screenshots of the same seeded pages at 1440×900 (desktop) and 390×844 (mobile), in the light theme.
2. axe-core runs on the main pages after the changes; serious and critical violations must be zero for the pages changed.
3. The quality gate (`validate.cjs`), unit tests, E2E suites and `npm run build` confirm nothing regressed.

## Requirements

- Docker Desktop running (local PostgreSQL + Neon HTTP proxy), then `npm run local:db`, `npm run local:migrate`, `npm run local:seed`, `npm run dev:local` (see `docs/local-development.md`).
- Microsoft Edge or Google Chrome installed (Playwright uses the `msedge` channel by default).
