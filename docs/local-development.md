# Local development

Runs IMS Network on your machine against a local Docker database. Nothing here touches Preview or Production services.

## Requirements

- Node.js (CI pins 26.13.0; 24.x works locally) and npm
- Docker Desktop, running
- Microsoft Edge or Google Chrome (for end-to-end tests)

## First run

1. Install dependencies:

   ```powershell
   npm ci --no-audit --no-fund
   ```

2. Create `.env.local` from `.env.example` and set:

   ```dotenv
   DATABASE_URL="postgres://postgres:postgres@db.localtest.me:5432/ims"
   DATABASE_URL_POOLED="postgres://postgres:postgres@db.localtest.me:5432/ims"
   BETTER_AUTH_SECRET="<at least 32 random characters>"
   BETTER_AUTH_URL="http://localhost:3000"
   RESEND_API_KEY="re_local_placeholder"
   RESEND_FROM_EMAIL="IMS Network <onboarding@resend.dev>"
   IMS_DEV_MEMORY_RATE_LIMIT="true"
   ```

   `db.localtest.me` resolves to 127.0.0.1. No email is sent with the placeholder key.

3. Start the database, apply migrations and seed test data:

   ```powershell
   npm run local:db
   ```

   ```powershell
   npm run local:migrate
   ```

   ```powershell
   npm run local:seed
   ```

4. Start the app:

   ```powershell
   npm run dev:local
   ```

   Open http://localhost:3000. Test accounts and their passwords are in `.local-credentials.txt` (git-ignored).

## Docker Desktop does not start (Windows)

If Docker Desktop stops after sleep or an unclean shutdown and then fails with "The file cannot be accessed by the system" on `Docker\run\dockerInference` or `docker-secrets-engine\engine.sock`, run:

```powershell
npm run local:docker
```

It moves the stale socket folders aside (nothing is deleted), restarts Docker Desktop and waits for the engine. The `*.stale-*` folders under `%LOCALAPPDATA%` can be removed later from File Explorer.

## How it works

| Piece | Purpose |
| --- | --- |
| `tools/local/docker-compose.yml` | PostgreSQL 17 and a local Neon HTTP proxy, both bound to 127.0.0.1 |
| `tools/local/init/01-neon-control-plane.sql` | Table the proxy needs to authorize the local endpoint (runs on a fresh volume) |
| `tools/local/neon-fetch-preload.cjs` | Loaded before Next.js by `dev:local`; sends Neon HTTP queries for `*.localtest.me` to the proxy. Ignores every other host |
| `tools/local/migrate.cjs` | Applies `drizzle/*.sql` with `psql` inside the container, one transaction per file, recorded in `drizzle.__drizzle_migrations` |
| `tools/local/seed.ts` | Admin, member, six sample alumni and one pending applicant. Idempotent. Refuses any non-local database |
| `src/server/redis/dev-rate-limit*.ts` | In-memory rate limits, active only with `NODE_ENV=development`, no `VERCEL`/`VERCEL_ENV`, and `IMS_DEV_MEMORY_RATE_LIMIT=true` |

Redis and the realtime relay stay disabled locally, as in Preview: refresh to see new messages.

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Unit tests (`tests/unit`, `node:test` through `tsx`) |
| `npm run test:e2e` | Playwright tests (`tests/e2e`) against the local stack, using installed Edge (`PLAYWRIGHT_CHANNEL=chrome` for Chrome) |
| `node tools/ci/validate.cjs` | Full quality gate used by CI, including the unit tests, TypeScript and ESLint |

## Reset

```powershell
docker compose -f tools/local/docker-compose.yml down -v
```

This deletes all local data. Run migrate and seed again afterwards.
