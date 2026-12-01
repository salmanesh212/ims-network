/* eslint-disable @typescript-eslint/no-require-imports -- Cross-platform CLI */
// Applies the committed Drizzle migrations to the LOCAL Docker database only.
// Runs each file with psql inside the local container, in one transaction per
// file, and records it in drizzle.__drizzle_migrations with the same hash and
// timestamp format as Drizzle's migrator. Usage: npm run local:migrate
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const CONTAINER = "ims-network-local-postgres-1";
const root = path.resolve(__dirname, "..", "..");

function psql(args, input) {
  const r = spawnSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "ims", "-v", "ON_ERROR_STOP=1", "-qAt", ...args],
    { input, encoding: "utf8" });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || "psql failed").trim());
  return r.stdout.trim();
}

const journal = JSON.parse(fs.readFileSync(path.join(root, "drizzle", "meta", "_journal.json"), "utf8"));
psql(["-c", "CREATE SCHEMA IF NOT EXISTS drizzle; CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint);"]);
const applied = new Set(psql(["-c", "SELECT hash FROM drizzle.__drizzle_migrations"]).split("\n").filter(Boolean));

let count = 0;
for (const entry of journal.entries) {
  const sql = fs.readFileSync(path.join(root, "drizzle", `${entry.tag}.sql`), "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");
  if (applied.has(hash)) continue;
  const body = sql.replace(/^\uFEFF/, "").replaceAll("--> statement-breakpoint", "");
  psql(["--single-transaction"], `${body}\n;INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('${hash}', ${Number(entry.when)});\n`);
  console.log(`applied ${entry.tag}`);
  count++;
}
console.log(`LOCAL_MIGRATE OK — ${count} migration(s) applied, ${journal.entries.length - count} already present.`);
