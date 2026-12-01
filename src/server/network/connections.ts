import "server-only";
import { z } from "zod";

import { requireActiveMember } from "@/server/account-state";
import { sql } from "@/server/db/sql";

import { canonicalPair, connectionTransition, type ConnectionAction } from "./policy-core";
import { loadRelation, NetworkActionError, requireRateLimit } from "./relations";

// Professional connections, blocking and saved members (Milestones 2–3).
// Every transition is one SQL statement whose WHERE clause encodes the state
// machine in policy-core.ts, so concurrent requests cannot create invalid states.

const memberId = z.string().min(1).max(255);
const requestMessage = z.preprocess((v) => (typeof v === "string" ? v.trim() : v),
  z.union([z.string().max(300), z.null(), z.undefined()])).transform((v) => v || null);

const messages: Record<string, string> = {
  SELF: "You cannot connect with yourself.",
  BLOCKED: "This member is not available.",
  DUPLICATE: "Your request is already pending.",
  ALREADY_CONNECTED: "You are already connected.",
  NOT_FOUND: "This request is no longer available.",
  NOT_ALLOWED: "This action is not available.",
};

async function explain(actorId: string, targetId: string, action: ConnectionAction): Promise<never> {
  const relation = await loadRelation(actorId, targetId);
  const outcome = connectionTransition(relation.connection, actorId, targetId, action, relation.blocked);
  const code = outcome.ok ? "NOT_FOUND" : outcome.error; // e.g. target inactive
  throw new NetworkActionError(code, messages[code] ?? messages.NOT_ALLOWED);
}

async function begin(targetInput: unknown, kind: "connectionRequest" | "networkAction") {
  const parsed = memberId.safeParse(targetInput);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT");
  const { session } = await requireActiveMember();
  const actorId = session.user.id;
  if (actorId === parsed.data) throw new NetworkActionError("SELF", messages.SELF);
  await requireRateLimit(kind, actorId);
  return { actorId, targetId: parsed.data, ...canonicalPair(actorId, parsed.data) };
}

const bothActiveAndUnblocked = (a: string, b: string) => sql`
  EXISTS (SELECT 1 FROM "application_user_state" WHERE "user_id" = ${a} AND "status" = 'ACTIVE')
  AND EXISTS (SELECT 1 FROM "application_user_state" WHERE "user_id" = ${b} AND "status" = 'ACTIVE')
  AND NOT EXISTS (SELECT 1 FROM "user_blocks" WHERE ("blocker_id" = ${a} AND "blocked_id" = ${b}) OR ("blocker_id" = ${b} AND "blocked_id" = ${a}))`;

export async function sendConnectionRequest(targetInput: unknown, messageInput: unknown) {
  const message = requestMessage.safeParse(messageInput);
  if (!message.success) throw new NetworkActionError("INVALID_INPUT", "Keep the message under 300 characters.");
  const { actorId, targetId, low, high } = await begin(targetInput, "connectionRequest");
  // A crossing request from the other member accepts their pending request.
  const rows = await sql`
    INSERT INTO "connections" ("low_user_id", "high_user_id", "requested_by", "status", "message")
    SELECT ${low}, ${high}, ${actorId}, 'PENDING', ${message.data}
    WHERE ${bothActiveAndUnblocked(actorId, targetId)}
    ON CONFLICT ("low_user_id", "high_user_id") DO UPDATE SET "status" = 'ACCEPTED', "responded_at" = now()
      WHERE "connections"."status" = 'PENDING' AND "connections"."requested_by" = ${targetId}
    RETURNING "status"`;
  if (rows.length !== 1) await explain(actorId, targetId, "REQUEST");
  return String(rows[0].status);
}

export async function respondToConnection(targetInput: unknown, decision: unknown) {
  if (decision !== "ACCEPT" && decision !== "DECLINE") throw new NetworkActionError("INVALID_INPUT");
  const { actorId, targetId, low, high } = await begin(targetInput, "networkAction");
  const rows = decision === "ACCEPT"
    ? await sql`UPDATE "connections" SET "status" = 'ACCEPTED', "responded_at" = now()
        WHERE "low_user_id" = ${low} AND "high_user_id" = ${high} AND "status" = 'PENDING' AND "requested_by" = ${targetId}
          AND ${bothActiveAndUnblocked(actorId, targetId)}
        RETURNING "status"`
    : await sql`DELETE FROM "connections"
        WHERE "low_user_id" = ${low} AND "high_user_id" = ${high} AND "status" = 'PENDING' AND "requested_by" = ${targetId}
        RETURNING "status"`;
  if (rows.length !== 1) await explain(actorId, targetId, decision);
}

export async function cancelConnectionRequest(targetInput: unknown) {
  const { actorId, targetId, low, high } = await begin(targetInput, "networkAction");
  const rows = await sql`DELETE FROM "connections"
    WHERE "low_user_id" = ${low} AND "high_user_id" = ${high} AND "status" = 'PENDING' AND "requested_by" = ${actorId}
    RETURNING "status"`;
  if (rows.length !== 1) await explain(actorId, targetId, "CANCEL");
}

export async function removeConnection(targetInput: unknown) {
  const { actorId, targetId, low, high } = await begin(targetInput, "networkAction");
  const rows = await sql`DELETE FROM "connections"
    WHERE "low_user_id" = ${low} AND "high_user_id" = ${high} AND "status" = 'ACCEPTED' RETURNING "status"`;
  if (rows.length !== 1) await explain(actorId, targetId, "REMOVE");
}

/** Blocking removes any connection or pending request and both members' saved entries. */
export async function blockMember(targetInput: unknown) {
  const { actorId, targetId, low, high } = await begin(targetInput, "networkAction");
  const [inserted] = await sql.transaction([
    sql`INSERT INTO "user_blocks" ("blocker_id", "blocked_id")
        SELECT ${actorId}, ${targetId} WHERE EXISTS (SELECT 1 FROM "user" WHERE "id" = ${targetId})
        ON CONFLICT DO NOTHING RETURNING "blocked_id"`,
    sql`DELETE FROM "connections" WHERE "low_user_id" = ${low} AND "high_user_id" = ${high}`,
    sql`DELETE FROM "saved_members" WHERE ("owner_id" = ${actorId} AND "saved_user_id" = ${targetId})
          OR ("owner_id" = ${targetId} AND "saved_user_id" = ${actorId})`,
  ]);
  return inserted.length === 1;
}

export async function unblockMember(targetInput: unknown) {
  const { actorId, targetId } = await begin(targetInput, "networkAction");
  await sql`DELETE FROM "user_blocks" WHERE "blocker_id" = ${actorId} AND "blocked_id" = ${targetId}`;
}

/** Adds or removes a saved member. Returns the new saved state. */
export async function toggleSavedMember(targetInput: unknown) {
  const { actorId, targetId } = await begin(targetInput, "networkAction");
  const removed = await sql`DELETE FROM "saved_members" WHERE "owner_id" = ${actorId} AND "saved_user_id" = ${targetId} RETURNING "owner_id"`;
  if (removed.length === 1) return false;
  const added = await sql`
    INSERT INTO "saved_members" ("owner_id", "saved_user_id")
    SELECT ${actorId}, ${targetId}
    WHERE ${bothActiveAndUnblocked(actorId, targetId)}
      AND (SELECT count(*) FROM "saved_members" WHERE "owner_id" = ${actorId}) < 500
    ON CONFLICT DO NOTHING RETURNING "owner_id"`;
  if (added.length !== 1) throw new NetworkActionError("NOT_ALLOWED", messages.BLOCKED);
  return true;
}

export type NetworkMember = { userId: string; displayName: string; headline: string | null; hasAvatar: boolean; avatarVersion: string; message: string | null; since: Date };

const toMember = (r: Record<string, unknown>): NetworkMember => ({
  userId: String(r.user_id), displayName: String(r.display_name), headline: r.headline ? String(r.headline) : null,
  hasAvatar: Boolean(r.avatar_url), avatarVersion: new Date(String(r.updated_at)).toISOString(),
  message: r.message ? String(r.message) : null, since: new Date(String(r.since)),
});

/** The signed-in member's network. Only ACTIVE counterparts are listed. */
export async function getMyNetwork() {
  const { session } = await requireActiveMember();
  const me = session.user.id;
  const [rows, blocked, saved] = await Promise.all([
    sql`SELECT c."status", c."requested_by", c."message", COALESCE(c."responded_at", c."created_at") AS "since",
          p."user_id", p."display_name", p."headline", p."avatar_url", p."updated_at"
        FROM "connections" c
        JOIN "profiles" p ON p."user_id" = CASE WHEN c."low_user_id" = ${me} THEN c."high_user_id" ELSE c."low_user_id" END
        JOIN "application_user_state" s ON s."user_id" = p."user_id" AND s."status" = 'ACTIVE'
        WHERE c."low_user_id" = ${me} OR c."high_user_id" = ${me}
        ORDER BY "since" DESC LIMIT 500`,
    sql`SELECT p."user_id", p."display_name", p."headline", p."avatar_url", p."updated_at", b."created_at" AS "since", NULL AS "message"
        FROM "user_blocks" b JOIN "profiles" p ON p."user_id" = b."blocked_id"
        WHERE b."blocker_id" = ${me} ORDER BY b."created_at" DESC LIMIT 200`,
    sql`SELECT p."user_id", p."display_name", p."headline", p."avatar_url", p."updated_at", sm."created_at" AS "since", NULL AS "message"
        FROM "saved_members" sm
        JOIN "profiles" p ON p."user_id" = sm."saved_user_id"
        JOIN "application_user_state" s ON s."user_id" = p."user_id" AND s."status" = 'ACTIVE'
        WHERE sm."owner_id" = ${me} ORDER BY sm."created_at" DESC LIMIT 500`,
  ]);
  return {
    connections: rows.filter((r) => r.status === "ACCEPTED").map(toMember),
    incoming: rows.filter((r) => r.status === "PENDING" && r.requested_by !== me).map(toMember),
    outgoing: rows.filter((r) => r.status === "PENDING" && r.requested_by === me).map(toMember),
    blocked: blocked.map(toMember),
    saved: saved.map(toMember),
  };
}

/** Pending incoming requests count, for navigation badges. */
export async function countIncomingRequests(me: string) {
  const [row] = await sql`SELECT count(*)::int AS "n" FROM "connections" c
    JOIN "application_user_state" s ON s."user_id" = c."requested_by" AND s."status" = 'ACTIVE'
    WHERE (c."low_user_id" = ${me} OR c."high_user_id" = ${me}) AND c."status" = 'PENDING' AND c."requested_by" <> ${me}`;
  return Number(row?.n ?? 0);
}
