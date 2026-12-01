import "server-only";
import { neon } from "@neondatabase/serverless";

import { serverEnv } from "@/server/env";

// Single tagged-template SQL client for new modules (parameterized queries only).
export const sql = neon(serverEnv.DATABASE_URL_POOLED);
