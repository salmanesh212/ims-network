# 05 — Tooling and Integrations

Inventory taken on 2026-11-30 in the Claude Code desktop session on Windows 11. Only tools actually checked are listed.

## Available and used in Milestone 0

| Tool | State | Used for |
| --- | --- | --- |
| Git | Fork cloned; `origin` = `salmanesh212/ims-network`, `upstream` = `hicham-4r/ims-network`; branch `ui-simplify-overview` with uncommitted changes | History and authorship review (31 commits, all by the upstream author) |
| GitHub CLI `gh` | Authenticated as the fork owner with `repo` and `workflow` scopes | Fork verification and clone only; nothing pushed |
| Node.js 24.16.0 / npm 11.16 | Installed | Project pins Node 26.13.0 in `.nvmrc` and CI; the app runs on 24.16 locally, but CI parity is not guaranteed |
| Docker Desktop | Running | Local PostgreSQL 17 and local Neon HTTP proxy (`ghcr.io/timowilhelm/local-neon-http-proxy`) |
| Built-in browser pane | Available | Manual UI checks of the running app |
| `npm audit` | Available | Dependency advisories (results in `03_SECURITY_REVIEW.md`) |
| `tools/ci/validate.cjs` | Available | Project quality gate (result in `00_CURRENT_STATE.md`) |

## Available but not used

- Claude in Chrome (the user's own browser): not needed; the built-in browser is enough for local testing.
- Desktop computer use: not needed.
- Design and document connectors in the session (Canva, Adobe, Figma, Notion, Slack, Gmail, and others): not relevant to the code work; several need authorization and were not touched.

## Not available

| Tool | Impact | Safe alternative |
| --- | --- | --- |
| Playwright | No automated E2E | Add as a dev dependency after approval (D2) |
| `psql` on the host | — | `docker exec ... psql` in the PostgreSQL container |
| Vercel CLI | No deployment inspection | Not needed for local work; deployments require the owner's approval anyway |
| Static analysis / security scanners (for example Semgrep) | Manual review only | Manual review plus `npm audit`; a scanner could be added after approval |
| Database MCP server | — | Read-only inspection through `docker exec psql` on the local database only |

## Rules applied

- No connection to any hosted (Preview or Production) database or Redis; all data access was local.
- No email sent, nothing deployed, nothing pushed, no external resource created.
- No new dependency installed; `npm ci` used the committed lockfile.
- The only network operations were cloning the fork, pulling the two Docker images and the `npm audit` registry query.
