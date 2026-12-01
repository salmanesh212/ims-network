import "server-only";
import { randomUUID } from "node:crypto";

import { sql } from "@/server/db/sql";
import { checkRateLimit, type RateLimitKind } from "@/server/redis/rate-limit";

import {
  canonicalPair,
  type ConnectionRow,
  type ConnectionStatus,
  type Relation,
} from "./policy-core";

export class NetworkActionError extends Error {
  constructor(readonly code: string, message = "This action is not available.") {
    super(message);
    this.name = "NetworkActionError";
  }
}

export type RelationSnapshot = Relation & {
  blockedByViewer: boolean;
  saved: boolean;
  connection: ConnectionRow;
};

/** Relation between two members, read in one statement. */
export async function loadRelation(viewerId: string, targetId: string, platformAdmin = false): Promise<RelationSnapshot> {
  if (viewerId === targetId) {
    return { self: true, blocked: false, blockedByViewer: false, saved: false, connected: false, platformAdmin, connection: null };
  }
  const { low, high } = canonicalPair(viewerId, targetId);
  const [row] = await sql`
    SELECT
      EXISTS (SELECT 1 FROM "user_blocks" b
              WHERE (b."blocker_id" = ${viewerId} AND b."blocked_id" = ${targetId})
                 OR (b."blocker_id" = ${targetId} AND b."blocked_id" = ${viewerId})) AS "blocked",
      EXISTS (SELECT 1 FROM "user_blocks" b
              WHERE b."blocker_id" = ${viewerId} AND b."blocked_id" = ${targetId}) AS "blockedByViewer",
      EXISTS (SELECT 1 FROM "saved_members" sm
              WHERE sm."owner_id" = ${viewerId} AND sm."saved_user_id" = ${targetId}) AS "saved",
      (SELECT c."status" FROM "connections" c WHERE c."low_user_id" = ${low} AND c."high_user_id" = ${high}) AS "status",
      (SELECT c."requested_by" FROM "connections" c WHERE c."low_user_id" = ${low} AND c."high_user_id" = ${high}) AS "requestedBy"`;
  const connection: ConnectionRow = row?.status
    ? { status: row.status as ConnectionStatus, requestedBy: String(row.requestedBy) }
    : null;
  return {
    self: false,
    blocked: Boolean(row?.blocked),
    blockedByViewer: Boolean(row?.blockedByViewer),
    saved: Boolean(row?.saved),
    connected: connection?.status === "ACCEPTED",
    platformAdmin,
    connection,
  };
}

/** Enforces a per-member limit; unavailable limiters fail closed for these mutations. */
export async function requireRateLimit(kind: RateLimitKind, actorId: string) {
  const decision = await checkRateLimit(kind, actorId, "deny");
  if (!decision.allowed) {
    throw new NetworkActionError(decision.reason === "limited" ? "RATE_LIMITED" : "RATE_LIMIT_UNAVAILABLE",
      decision.reason === "limited" ? "Too many requests. Please try again later." : "This action is temporarily unavailable.");
  }
}

export type AuditValue = string | number | boolean | null;

/** Builds an audit-log insert to run alone or inside a transaction batch. */
export function auditInsert(actorId: string, action: string, targetType: string, targetId: string, metadata: Record<string, AuditValue> = {}) {
  return sql`INSERT INTO "audit_logs" ("id", "actor_user_id", "action", "target_type", "target_id", "metadata", "created_at")
    VALUES (${randomUUID()}, ${actorId}, ${action}, ${targetType}, ${targetId}, ${JSON.stringify(metadata)}::jsonb, now())`;
}
