import "server-only";
import { randomUUID } from "node:crypto";

import { requireActiveMember, requireAdmin } from "@/server/account-state";
import { sql } from "@/server/db/sql";
import { auditInsert, NetworkActionError, requireRateLimit } from "@/server/network/relations";

import { cohortSchema, verificationRequestSchema } from "./professional-validation";
import { normalizeSearchText } from "./normalize";

// Academic verification (Milestone 1). Separate from account approval:
// a member's self-declared status or cohort never grants a verified state;
// only an administrator decision does, and every decision is audited.

export async function getOwnVerification() {
  const { session } = await requireActiveMember();
  const [row] = await sql`SELECT v."status", v."claimed_status", v."claimed_cohort_id", c."label" AS "cohort_label",
      v."submitted_at", v."review_note"
    FROM "member_verifications" v LEFT JOIN "cohorts" c ON c."id" = v."claimed_cohort_id"
    WHERE v."user_id" = ${session.user.id}`;
  return {
    status: String(row?.status ?? "UNVERIFIED"),
    claimedStatus: row?.claimed_status ? String(row.claimed_status) : null,
    cohortLabel: row?.cohort_label ? String(row.cohort_label) : null,
    reviewNote: row?.status === "REJECTED" && row.review_note ? String(row.review_note) : null,
  };
}

export async function submitVerificationRequest(input: unknown) {
  const parsed = verificationRequestSchema.safeParse(input);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid request.");
  const { session } = await requireActiveMember();
  await requireRateLimit("verificationRequest", session.user.id);
  const v = parsed.data;
  const rows = await sql`
    INSERT INTO "member_verifications" ("user_id", "status", "claimed_status", "claimed_cohort_id", "evidence", "submitted_at")
    VALUES (${session.user.id}, 'PENDING', ${v.claimedStatus}, (SELECT "id" FROM "cohorts" WHERE "id" = ${v.claimedCohortId}), ${v.evidence}, now())
    ON CONFLICT ("user_id") DO UPDATE SET "status" = 'PENDING', "claimed_status" = EXCLUDED."claimed_status",
      "claimed_cohort_id" = EXCLUDED."claimed_cohort_id", "evidence" = EXCLUDED."evidence", "submitted_at" = now(),
      "reviewed_by" = NULL, "reviewed_at" = NULL, "review_note" = NULL
    WHERE "member_verifications"."status" <> 'PENDING'
    RETURNING "user_id"`;
  if (rows.length !== 1) throw new NetworkActionError("ALREADY_PENDING", "A verification request is already under review.");
}

export async function listVerificationQueue() {
  await requireAdmin();
  const rows = await sql`
    SELECT v."user_id", p."display_name", u."email", v."claimed_status", c."label" AS "cohort_label", v."evidence", v."submitted_at"
    FROM "member_verifications" v
    JOIN "profiles" p ON p."user_id" = v."user_id"
    JOIN "user" u ON u."id" = v."user_id"
    LEFT JOIN "cohorts" c ON c."id" = v."claimed_cohort_id"
    WHERE v."status" = 'PENDING'
    ORDER BY v."submitted_at" ASC LIMIT 50`;
  return rows.map((r) => ({
    userId: String(r.user_id), displayName: String(r.display_name), email: String(r.email),
    claimedStatus: String(r.claimed_status), cohortLabel: r.cohort_label ? String(r.cohort_label) : null,
    evidence: String(r.evidence ?? ""), submittedAt: new Date(String(r.submitted_at)),
  }));
}

export async function decideVerification(userId: unknown, decision: unknown, note: unknown) {
  if (typeof userId !== "string" || userId.length > 255 || (decision !== "APPROVE" && decision !== "REJECT")) {
    throw new NetworkActionError("INVALID_INPUT");
  }
  const reviewNote = typeof note === "string" ? note.trim().slice(0, 300) : "";
  if (decision === "REJECT" && reviewNote.length < 3) throw new NetworkActionError("INVALID_INPUT", "Give a short reason for the rejection.");
  const { session } = await requireAdmin();
  if (session.user.id === userId) throw new NetworkActionError("CONFLICT_OF_INTEREST", "You cannot review your own verification.");
  await requireRateLimit("adminModeration", session.user.id);
  // One statement: the audit row exists if and only if the decision was applied.
  const result = await sql`
    WITH updated AS (
      UPDATE "member_verifications" SET
        "status" = CASE WHEN ${decision} = 'REJECT' THEN 'REJECTED'
                        WHEN "claimed_status" = 'STUDENT' THEN 'VERIFIED_STUDENT' ELSE 'VERIFIED_GRADUATE' END,
        "reviewed_by" = ${session.user.id}, "reviewed_at" = now(), "review_note" = ${reviewNote || null}
      WHERE "user_id" = ${userId} AND "status" = 'PENDING'
      RETURNING "user_id", "status"
    ), audited AS (
      INSERT INTO "audit_logs" ("id", "actor_user_id", "action", "target_type", "target_id", "metadata", "created_at")
      SELECT ${randomUUID()}, ${session.user.id}, ${decision === "APPROVE" ? "VERIFICATION_APPROVED" : "VERIFICATION_REJECTED"},
        'USER', updated."user_id", jsonb_build_object('status', updated."status"), now()
      FROM updated RETURNING "id"
    )
    SELECT updated."user_id" FROM updated`;
  if (result.length !== 1) throw new NetworkActionError("NOT_FOUND", "This request was already reviewed.");
}

export async function createCohort(input: unknown) {
  const parsed = cohortSchema.safeParse(input);
  if (!parsed.success) throw new NetworkActionError("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid promotion.");
  const { session } = await requireAdmin();
  await requireRateLimit("adminModeration", session.user.id);
  const id = randomUUID();
  const c = parsed.data;
  const rows = await sql`INSERT INTO "cohorts" ("id", "label", "label_key", "enrollment_year", "graduation_year", "created_by")
    VALUES (${id}, ${c.label}, ${normalizeSearchText(c.label)}, ${c.enrollmentYear}, ${c.graduationYear}, ${session.user.id})
    ON CONFLICT ("label_key") DO NOTHING RETURNING "id"`;
  if (rows.length !== 1) throw new NetworkActionError("DUPLICATE", "A promotion with this name already exists.");
  await auditInsert(session.user.id, "COHORT_CREATED", "COHORT", id, { label: c.label });
  return id;
}
