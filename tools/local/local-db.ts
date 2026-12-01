// Shared helper for local-only database scripts. Refuses any non-local database.
import { config } from "dotenv";
import { neon, neonConfig } from "@neondatabase/serverless";

config({ path: ".env.local", quiet: true });

const LOCAL_HOSTS = new Set(["db.localtest.me", "localtest.me"]);

export function localDatabaseUrl(name: "DATABASE_URL" | "DATABASE_URL_POOLED" = "DATABASE_URL"): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set in .env.local.`);
  const url = new URL(value);
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run: ${name} does not point to the local Docker database (*.localtest.me).`);
  }
  if (process.env.VERCEL || process.env.VERCEL_ENV) throw new Error("Refusing to run on Vercel.");
  return value;
}

export function localSql() {
  const url = localDatabaseUrl();
  neonConfig.fetchEndpoint = () => "http://localhost:4444/sql";
  return neon(url);
}
