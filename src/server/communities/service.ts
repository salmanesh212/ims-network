import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { requireActiveMember } from "@/server/account-state";
import { sql } from "@/server/db/sql";
import {
  canManageMember,
  canModerateGroup,
  canPostInGroup,
  canReadGroup,
  slugify,
  type GroupMembership,
  type GroupMembershipStatus,
  type GroupRole,
} from "@/server/network/policy-core";
import { auditInsert, NetworkActionError, requireRateLimit } from "@/server/network/relations";

// Promotions and interest communities (Milestone 4).
// Every read and mutation re-derives the viewer's membership in SQL.
// Group roles never grant platform rights or access to direct messages.

type Row = Record<string, unknown>;
const slugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/);
const idSchema = z.string().min(1).max(255);
function parseId(value: unknown): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT");
  return parsed.data;
}

export type GroupSummary = {
  id: string; slug: string; name: string; description: string | null; kind: "COHORT" | "INTEREST";
  visibility: "PUBLIC" | "PRIVATE"; cohortLabel: string | null; memberCount: number; lastActivity: Date | null;
  membership: GroupMembership;
};

const toSummary = (r: Row): GroupSummary => ({
  id: String(r.id), slug: String(r.slug), name: String(r.name), description: r.description ? String(r.description) : null,
  kind: r.kind as GroupSummary["kind"], visibility: r.visibility as GroupSummary["visibility"],
  cohortLabel: r.cohort_label ? String(r.cohort_label) : null, memberCount: Number(r.member_count ?? 0),
  lastActivity: r.last_activity ? new Date(String(r.last_activity)) : null,
  membership: r.my_role ? { role: r.my_role as GroupRole, status: r.my_status as GroupMembershipStatus } : null,
});

const groupSelect = (me: string) => sql`
  SELECT g."id", g."slug", g."name", g."description", g."kind", g."visibility", g."cohort_id", c."label" AS "cohort_label",
    (SELECT count(*)::int FROM "group_memberships" m WHERE m."group_id" = g."id" AND m."status" = 'ACTIVE') AS "member_count",
    (SELECT max(gp."created_at") FROM "group_posts" gp WHERE gp."group_id" = g."id" AND gp."deleted_at" IS NULL) AS "last_activity",
    mine."role" AS "my_role", mine."status" AS "my_status"
  FROM "groups" g
  LEFT JOIN "cohorts" c ON c."id" = g."cohort_id"
  LEFT JOIN "group_memberships" mine ON mine."group_id" = g."id" AND mine."user_id" = ${me}`;

export async function listGroups(search?: string) {
  const { session, accountState } = await requireActiveMember();
  const me = session.user.id;
  const q = typeof search === "string" ? search.normalize("NFKC").trim().toLocaleLowerCase("en-US").slice(0, 80) : "";
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await sql`${groupSelect(me)}
    WHERE g."archived_at" IS NULL AND (${q} = '' OR lower(g."name") LIKE ${pattern} OR lower(coalesce(g."description", '')) LIKE ${pattern})
    ORDER BY (mine."status" = 'ACTIVE') DESC NULLS LAST, g."kind", g."name" LIMIT 100`;
  return { groups: rows.map(toSummary), canCreate: accountState.role === "ADMIN" };
}

async function loadGroup(slug: unknown, me: string) {
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return null;
  const [row] = await sql`${groupSelect(me)} WHERE g."slug" = ${parsed.data} AND g."archived_at" IS NULL`;
  return row ? toSummary(row) : null;
}

export type GroupPost = { id: string; kind: string; title: string | null; body: string; eventAt: Date | null; eventLocation: string | null;
  createdAt: Date; author: { userId: string; displayName: string; hasAvatar: boolean; avatarVersion: string }; canDelete: boolean };

/** Group page. Posts and members are returned only when the viewer may read the group. */
export async function getGroupPage(slug: unknown) {
  const { session, accountState } = await requireActiveMember();
  const me = session.user.id;
  const group = await loadGroup(slug, me);
  if (!group) return null;
  const readable = canReadGroup(group.visibility, group.membership);
  if (!readable) return { group, readable, posts: [], members: [], pending: [], reports: [], isPlatformAdmin: accountState.role === "ADMIN" };
  const moderator = canModerateGroup(group.membership);
  const [posts, members, pending, reports] = await Promise.all([
    sql`SELECT gp."id", gp."kind", gp."title", gp."body", gp."event_at", gp."event_location", gp."created_at",
          p."user_id", p."display_name", p."avatar_url", p."updated_at"
        FROM "group_posts" gp JOIN "profiles" p ON p."user_id" = gp."author_id"
        WHERE gp."group_id" = ${group.id} AND gp."deleted_at" IS NULL
          AND NOT EXISTS (SELECT 1 FROM "user_blocks" b WHERE b."blocker_id" = ${me} AND b."blocked_id" = gp."author_id")
        ORDER BY (gp."kind" = 'ANNOUNCEMENT') DESC, gp."created_at" DESC LIMIT 50`,
    // Member lists respect profile visibility and blocks, like the directory.
    sql`SELECT m."role", p."user_id", p."display_name", p."headline", p."avatar_url", p."updated_at"
        FROM "group_memberships" m
        JOIN "profiles" p ON p."user_id" = m."user_id"
        JOIN "application_user_state" s ON s."user_id" = m."user_id" AND s."status" = 'ACTIVE'
        WHERE m."group_id" = ${group.id} AND m."status" = 'ACTIVE'
          AND (p."user_id" = ${me} OR p."profile_visibility" = 'MEMBERS' OR m."role" <> 'MEMBER')
          AND NOT EXISTS (SELECT 1 FROM "user_blocks" b WHERE (b."blocker_id" = ${me} AND b."blocked_id" = p."user_id")
            OR (b."blocker_id" = p."user_id" AND b."blocked_id" = ${me}))
        ORDER BY CASE m."role" WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 WHEN 'MODERATOR' THEN 2 ELSE 3 END, p."display_name_search"
        LIMIT 200`,
    moderator ? sql`SELECT p."user_id", p."display_name", p."avatar_url", p."updated_at", m."created_at"
        FROM "group_memberships" m JOIN "profiles" p ON p."user_id" = m."user_id"
        WHERE m."group_id" = ${group.id} AND m."status" = 'PENDING' ORDER BY m."created_at" LIMIT 100` : Promise.resolve([]),
    moderator ? sql`SELECT r."id", r."reason", r."created_at", gp."id" AS "post_id", left(gp."body", 160) AS "excerpt"
        FROM "group_post_reports" r JOIN "group_posts" gp ON gp."id" = r."post_id"
        WHERE gp."group_id" = ${group.id} AND r."status" = 'OPEN' AND gp."deleted_at" IS NULL
          AND gp."author_id" <> ${me} AND r."reporter_id" <> ${me}
        ORDER BY r."created_at" LIMIT 50` : Promise.resolve([]),
  ]);
  const person = (r: Row) => ({ userId: String(r.user_id), displayName: String(r.display_name), hasAvatar: Boolean(r.avatar_url),
    avatarVersion: new Date(String(r.updated_at)).toISOString() });
  return {
    group, readable, moderator, isPlatformAdmin: accountState.role === "ADMIN",
    posts: posts.map((r): GroupPost => ({ id: String(r.id), kind: String(r.kind), title: r.title ? String(r.title) : null,
      body: String(r.body), eventAt: r.event_at ? new Date(String(r.event_at)) : null,
      eventLocation: r.event_location ? String(r.event_location) : null, createdAt: new Date(String(r.created_at)),
      author: person(r), canDelete: r.user_id === me || moderator })),
    members: members.map((r) => ({ ...person(r), role: String(r.role) as GroupRole, headline: r.headline ? String(r.headline) : null })),
    pending: pending.map(person),
    reports: reports.map((r) => ({ id: String(r.id), reason: String(r.reason), postId: String(r.post_id), excerpt: String(r.excerpt) })),
  };
}

// ------------------------------------------------------------------ Mutations

const createSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.preprocess((v) => (typeof v === "string" ? v.trim() || null : null), z.string().max(1000).nullable()),
  kind: z.enum(["COHORT", "INTEREST"]),
  visibility: z.enum(["PUBLIC", "PRIVATE"]),
  cohortId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()),
}).strict().refine((g) => (g.kind === "COHORT") === Boolean(g.cohortId), { message: "A promotion group needs exactly one promotion." });

/** Platform administrators create groups (decision D6). The creator becomes the group owner. */
export async function createGroup(input: unknown) {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid group.");
  const { session, accountState } = await requireActiveMember();
  if (accountState.role !== "ADMIN") throw new NetworkActionError("FORBIDDEN", "Only administrators can create groups.");
  const me = session.user.id;
  await requireRateLimit("groupCreate", me);
  const g = parsed.data;
  const slug = slugify(g.name);
  if (!slugSchema.safeParse(slug).success) throw new NetworkActionError("INVALID_INPUT", "Choose a name with letters or digits.");
  const id = randomUUID();
  try {
    await sql.transaction([
      sql`INSERT INTO "groups" ("id", "slug", "name", "description", "kind", "visibility", "cohort_id", "created_by")
          VALUES (${id}, ${slug}, ${g.name}, ${g.description}, ${g.kind}, ${g.visibility}, ${g.cohortId}, ${me})`,
      sql`INSERT INTO "group_memberships" ("group_id", "user_id", "role", "status") VALUES (${id}, ${me}, 'OWNER', 'ACTIVE')`,
      auditInsert(me, "GROUP_CREATED", "GROUP", id, { kind: g.kind, visibility: g.visibility }),
    ]);
  } catch {
    throw new NetworkActionError("DUPLICATE", "A group with this name or promotion already exists.");
  }
  return slug;
}

async function context(slug: unknown, kind: "groupJoin" | "groupPost" | "groupModeration" | "contentReport" = "groupModeration") {
  const { session, accountState } = await requireActiveMember();
  const me = session.user.id;
  await requireRateLimit(kind, me);
  const group = await loadGroup(slug, me);
  if (!group) throw new NetworkActionError("NOT_FOUND", "This group is not available.");
  return { me, group, platformAdmin: accountState.role === "ADMIN" };
}

/**
 * Public interest groups: join immediately. Private groups: request (PENDING).
 * Promotion groups: only members whose verified promotion matches can join.
 */
export async function joinGroup(slug: unknown) {
  const { me, group } = await context(slug, "groupJoin");
  if (group.membership?.status === "BANNED") throw new NetworkActionError("FORBIDDEN", "You cannot join this group.");
  if (group.membership) return group.membership.status;
  const rows = await sql`
    INSERT INTO "group_memberships" ("group_id", "user_id", "role", "status")
    SELECT g."id", ${me}, 'MEMBER',
      CASE WHEN g."kind" = 'COHORT' THEN 'ACTIVE' WHEN g."visibility" = 'PRIVATE' THEN 'PENDING' ELSE 'ACTIVE' END
    FROM "groups" g
    WHERE g."id" = ${group.id} AND g."archived_at" IS NULL
      AND (g."kind" <> 'COHORT' OR EXISTS (SELECT 1 FROM "member_verifications" v WHERE v."user_id" = ${me}
           AND v."status" IN ('VERIFIED_STUDENT', 'VERIFIED_GRADUATE') AND v."claimed_cohort_id" = g."cohort_id"))
    ON CONFLICT DO NOTHING RETURNING "status"`;
  if (rows.length !== 1) {
    throw new NetworkActionError("NOT_ELIGIBLE", group.kind === "COHORT"
      ? "Promotion groups are open to members whose promotion has been verified."
      : "You cannot join this group.");
  }
  return String(rows[0].status);
}

export async function leaveGroup(slug: unknown) {
  const { me, group } = await context(slug, "groupJoin");
  if (group.membership?.role === "OWNER") throw new NetworkActionError("OWNER", "Transfer ownership before leaving the group.");
  await sql`DELETE FROM "group_memberships" WHERE "group_id" = ${group.id} AND "user_id" = ${me} AND "role" <> 'OWNER' AND "status" <> 'BANNED'`;
}

async function targetMembership(groupId: string, userId: string): Promise<GroupMembership> {
  const [row] = await sql`SELECT "role", "status" FROM "group_memberships" WHERE "group_id" = ${groupId} AND "user_id" = ${userId}`;
  return row ? { role: row.role as GroupRole, status: row.status as GroupMembershipStatus } : null;
}

export async function reviewJoinRequest(slug: unknown, userInput: unknown, decision: unknown) {
  const userId = parseId(userInput);
  if (decision !== "APPROVE" && decision !== "REJECT") throw new NetworkActionError("INVALID_INPUT");
  const { me, group } = await context(slug);
  const target = await targetMembership(group.id, userId);
  if (!canManageMember(group.membership, target)) throw new NetworkActionError("FORBIDDEN");
  if (decision === "APPROVE") {
    await sql`UPDATE "group_memberships" SET "status" = 'ACTIVE' WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "status" = 'PENDING'`;
  } else {
    await sql`DELETE FROM "group_memberships" WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "status" = 'PENDING'`;
  }
  await auditInsert(me, decision === "APPROVE" ? "GROUP_REQUEST_APPROVED" : "GROUP_REQUEST_REJECTED", "GROUP", group.id, { member: userId });
}

export async function setMemberRole(slug: unknown, userInput: unknown, roleInput: unknown) {
  const userId = parseId(userInput);
  const role = z.enum(["ADMIN", "MODERATOR", "MEMBER"]).safeParse(roleInput);
  if (!role.success) throw new NetworkActionError("INVALID_INPUT");
  const { me, group } = await context(slug);
  const target = await targetMembership(group.id, userId);
  if (target?.status !== "ACTIVE" || !canManageMember(group.membership, target, role.data)) throw new NetworkActionError("FORBIDDEN");
  await sql.transaction([
    sql`UPDATE "group_memberships" SET "role" = ${role.data} WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "role" <> 'OWNER'`,
    auditInsert(me, "GROUP_ROLE_CHANGED", "GROUP", group.id, { member: userId, role: role.data }),
  ]);
}

export async function removeMember(slug: unknown, userInput: unknown, ban: boolean) {
  const userId = parseId(userInput);
  const { me, group } = await context(slug);
  const target = await targetMembership(group.id, userId);
  if (!target || !canManageMember(group.membership, target, "MEMBER") || userId === me) throw new NetworkActionError("FORBIDDEN");
  await sql.transaction([
    ban
      ? sql`UPDATE "group_memberships" SET "status" = 'BANNED', "role" = 'MEMBER' WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "role" <> 'OWNER'`
      : sql`DELETE FROM "group_memberships" WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "role" <> 'OWNER'`,
    auditInsert(me, ban ? "GROUP_MEMBER_BANNED" : "GROUP_MEMBER_REMOVED", "GROUP", group.id, { member: userId }),
  ]);
}

/** Only the owner transfers ownership, to an active member; the former owner becomes an admin. */
export async function transferOwnership(slug: unknown, userInput: unknown) {
  const userId = parseId(userInput);
  const { me, group } = await context(slug);
  if (group.membership?.role !== "OWNER" || group.membership.status !== "ACTIVE" || userId === me) throw new NetworkActionError("FORBIDDEN");
  const target = await targetMembership(group.id, userId);
  if (target?.status !== "ACTIVE") throw new NetworkActionError("INVALID_INPUT", "The new owner must be an active member.");
  // Demote first: a partial unique index allows only one owner per group.
  await sql.transaction([
    sql`UPDATE "group_memberships" SET "role" = 'ADMIN' WHERE "group_id" = ${group.id} AND "user_id" = ${me} AND "role" = 'OWNER'`,
    sql`UPDATE "group_memberships" SET "role" = 'OWNER' WHERE "group_id" = ${group.id} AND "user_id" = ${userId} AND "status" = 'ACTIVE'`,
    auditInsert(me, "GROUP_OWNERSHIP_TRANSFERRED", "GROUP", group.id, { newOwner: userId }),
  ]);
}

/** Archiving hides a group without deleting history. Owner or platform administrator. */
export async function archiveGroup(slug: unknown) {
  const { me, group, platformAdmin } = await context(slug);
  if (!platformAdmin && group.membership?.role !== "OWNER") throw new NetworkActionError("FORBIDDEN");
  await sql.transaction([
    sql`UPDATE "groups" SET "archived_at" = now() WHERE "id" = ${group.id} AND "archived_at" IS NULL`,
    auditInsert(me, "GROUP_ARCHIVED", "GROUP", group.id),
  ]);
}

const postSchema = z.object({
  kind: z.enum(["DISCUSSION", "ANNOUNCEMENT", "EVENT"]),
  title: z.preprocess((v) => (typeof v === "string" ? v.trim() || null : null), z.string().max(120).nullable()),
  body: z.string().trim().min(1).max(4000),
  eventAt: z.preprocess((v) => (v === "" || v == null ? null : new Date(String(v))), z.date().nullable()),
  eventLocation: z.preprocess((v) => (typeof v === "string" ? v.trim() || null : null), z.string().max(120).nullable()),
}).strict().refine((p) => p.kind !== "EVENT" || (p.eventAt !== null && !Number.isNaN(p.eventAt.getTime())), {
  message: "An event needs a date and time.",
});

export async function createPost(slug: unknown, input: unknown) {
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid post.");
  const { me, group } = await context(slug, "groupPost");
  if (!canPostInGroup(parsed.data.kind, group.membership)) {
    throw new NetworkActionError("FORBIDDEN", parsed.data.kind === "DISCUSSION"
      ? "Join the group to take part." : "Only moderators can publish announcements and events.");
  }
  const p = parsed.data;
  const rows = await sql`
    INSERT INTO "group_posts" ("id", "group_id", "author_id", "kind", "title", "body", "event_at", "event_location")
    SELECT ${randomUUID()}, ${group.id}, ${me}, ${p.kind}, ${p.title}, ${p.body}, ${p.eventAt?.toISOString() ?? null}, ${p.eventLocation}
    WHERE EXISTS (SELECT 1 FROM "group_memberships" WHERE "group_id" = ${group.id} AND "user_id" = ${me} AND "status" = 'ACTIVE')
    RETURNING "id"`;
  if (rows.length !== 1) throw new NetworkActionError("FORBIDDEN", "Join the group to take part.");
}

export async function deletePost(slug: unknown, postInput: unknown) {
  const postId = parseId(postInput);
  const { me, group } = await context(slug);
  const moderator = canModerateGroup(group.membership);
  const rows = await sql`
    UPDATE "group_posts" SET "deleted_at" = now(), "deleted_by" = ${me}
    WHERE "id" = ${postId} AND "group_id" = ${group.id} AND "deleted_at" IS NULL AND ("author_id" = ${me} OR ${moderator})
    RETURNING "author_id"`;
  if (rows.length !== 1) throw new NetworkActionError("NOT_FOUND", "This post is not available.");
  if (rows[0].author_id !== me) {
    await sql.transaction([
      sql`UPDATE "group_post_reports" SET "status" = 'REMOVED' WHERE "post_id" = ${postId} AND "status" = 'OPEN'`,
      auditInsert(me, "GROUP_POST_REMOVED", "GROUP", group.id, { post: postId }),
    ]);
  }
}

export async function reportPost(slug: unknown, postInput: unknown, reasonInput: unknown) {
  const postId = parseId(postInput);
  const reason = z.enum(["SPAM", "HARASSMENT", "OTHER"]).safeParse(reasonInput);
  if (!reason.success) throw new NetworkActionError("INVALID_INPUT");
  const { me, group } = await context(slug, "contentReport");
  if (!canReadGroup(group.visibility, group.membership)) throw new NetworkActionError("FORBIDDEN");
  await sql`
    INSERT INTO "group_post_reports" ("id", "post_id", "reporter_id", "reason")
    SELECT ${randomUUID()}, gp."id", ${me}, ${reason.data} FROM "group_posts" gp
    WHERE gp."id" = ${postId} AND gp."group_id" = ${group.id} AND gp."deleted_at" IS NULL AND gp."author_id" <> ${me}
    ON CONFLICT ("reporter_id", "post_id") DO NOTHING`;
}

export async function dismissReport(slug: unknown, reportInput: unknown) {
  const reportId = parseId(reportInput);
  const { me, group } = await context(slug);
  if (!canModerateGroup(group.membership)) throw new NetworkActionError("FORBIDDEN");
  await sql`UPDATE "group_post_reports" r SET "status" = 'DISMISSED' FROM "group_posts" gp
    WHERE r."id" = ${reportId} AND gp."id" = r."post_id" AND gp."group_id" = ${group.id} AND r."status" = 'OPEN'
      AND r."reporter_id" <> ${me} AND gp."author_id" <> ${me}`;
}
