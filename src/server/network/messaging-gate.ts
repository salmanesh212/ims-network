import "server-only";

import { sql } from "@/server/db/sql";

import { canStartConversation, type MessagePermission } from "./policy-core";
import { loadRelation } from "./relations";

/**
 * Milestone 3 messaging rules, checked before the existing conversation and
 * message SQL (which keeps its own membership and ACTIVE checks):
 * - a block in either direction stops opening conversations and sending messages;
 * - a NEW conversation also needs the recipient's message permission
 *   (any member, or connections only). Existing conversations keep working.
 */
export async function mayOpenConversation(actorId: string, targetId: string): Promise<boolean> {
  if (actorId === targetId) return false;
  const [relation, [row]] = await Promise.all([
    loadRelation(actorId, targetId),
    sql`SELECT p."message_permission",
          EXISTS (SELECT 1 FROM "conversations" c
                  WHERE (c."low_user_id" = ${actorId} AND c."high_user_id" = ${targetId})
                     OR (c."low_user_id" = ${targetId} AND c."high_user_id" = ${actorId})) AS "existing"
        FROM "profiles" p WHERE p."user_id" = ${targetId}`,
  ]);
  if (!row || relation.blocked) return false;
  return Boolean(row.existing) || canStartConversation(row.message_permission as MessagePermission, relation);
}

/** True when the actor belongs to the conversation and a block exists with the other participant. */
export async function conversationBlocked(actorId: string, conversationId: string): Promise<boolean> {
  const [row] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM "conversation_members" me
      JOIN "conversation_members" other ON other."conversation_id" = me."conversation_id" AND other."user_id" <> me."user_id"
      JOIN "user_blocks" b ON (b."blocker_id" = me."user_id" AND b."blocked_id" = other."user_id")
                           OR (b."blocker_id" = other."user_id" AND b."blocked_id" = me."user_id")
      WHERE me."conversation_id" = ${conversationId} AND me."user_id" = ${actorId}
    ) AS "blocked"`;
  return Boolean(row?.blocked);
}
