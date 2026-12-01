import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Reads the git-ignored file written by `npm run local:seed`. Seeded sample
// members share the password of membre@ims.local.
export function localPassword(email: string): string {
  const lines = readFileSync(".local-credentials.txt", "utf8").split(/\r?\n/);
  const find = (e: string) => {
    const index = lines.findIndex((line) => line.trim() === `email: ${e}`);
    return index < 0 ? null : lines[index + 1]?.replace(/^password:\s*/, "").trim() || null;
  };
  const password = find(email) ?? (email.endsWith("@ims.local") ? find("membre@ims.local") : null);
  if (!password) throw new Error(`No local credentials for ${email}. Run npm run local:seed.`);
  return password;
}

/** Runs SQL against the LOCAL Docker database only, for test setup and cleanup. */
export function localDb(sql: string): string {
  return execFileSync("docker", ["exec", "-i", "ims-network-local-postgres-1", "psql", "-U", "postgres", "-d", "ims", "-v", "ON_ERROR_STOP=1", "-qAt"],
    { input: sql, encoding: "utf8" }).trim();
}

export const userId = (email: string) => localDb(`SELECT id FROM "user" WHERE email = '${email.replace(/'/g, "''")}'`);
