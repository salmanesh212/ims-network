import "server-only";
import { z } from "zod";

import { requireActiveMemberPage } from "@/server/account-state/routing";
import { sql } from "@/server/db/sql";
import { enforceMemberDirectoryRateLimit } from "@/server/members/search-rate-limit";
import { checkRateLimit } from "@/server/redis/rate-limit";

// Advanced alumni directory (Milestone 2). All filtering happens in SQL; the
// visibility and block predicates are part of every query; only directory-safe
// columns are selected (never email, contact links or private settings).

export const DIRECTORY_PAGE_SIZE = 12;
const MAX_PAGE = 50;
const year = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(1950).max(2100).optional());
const text = (max: number) => z.preprocess((v) => (typeof v === "string" ? v.normalize("NFKC").trim().replace(/\s+/g, " ") || undefined : undefined), z.string().max(max).optional());

export const directoryQuerySchema = z.object({
  q: text(80),
  cohort: text(64),
  year,
  enrollment: year,
  company: text(80),
  industry: text(80),
  title: text(80),
  location: text(80),
  country: z.preprocess((v) => (typeof v === "string" && v ? v.trim().toUpperCase() : undefined), z.string().regex(/^[A-Z]{2}$/).optional()),
  skills: text(200),
  status: z.preprocess((v) => v || undefined, z.enum(["EMPLOYED", "SELF_EMPLOYED", "SEEKING", "STUDYING", "OTHER"]).optional()),
  academic: z.preprocess((v) => v || undefined, z.enum(["STUDENT", "GRADUATE"]).optional()),
  mentorship: z.preprocess((v) => v || undefined, z.enum(["open", "seeking", "unavailable"]).optional()),
  open: z.preprocess((v) => v || undefined, z.enum(["internship", "pfe", "employment", "collaboration"]).optional()),
  saved: z.preprocess((v) => v === "1" || undefined, z.literal(true).optional()),
  verified: z.preprocess((v) => v === "1" || undefined, z.literal(true).optional()),
  sort: z.preprocess((v) => v || "name", z.enum(["name", "recent", "graduation"])),
  page: z.preprocess((v) => (v === "" || v == null ? 1 : Number(v)), z.number().int().min(1).max(MAX_PAGE)),
});
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;

export class InvalidDirectorySearchError extends Error {}

const like = (value: string) => `%${value.toLocaleLowerCase("en-US").replace(/[\\%_]/g, "\\$&")}%`;

export function parseDirectoryQuery(params: Record<string, string | string[] | undefined>): DirectoryQuery {
  const flat = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "string" ? v : undefined]));
  const parsed = directoryQuerySchema.safeParse(flat);
  if (!parsed.success) throw new InvalidDirectorySearchError();
  return parsed.data;
}

export type DirectoryMember = {
  userId: string; displayName: string; headline: string | null; jobTitle: string | null; company: string | null;
  location: string | null; countryCode: string | null; graduationYear: number | null; cohortLabel: string | null;
  skills: string[]; mentorship: string | null; openTo: string[]; verified: boolean;
  connection: "NONE" | "CONNECTED" | "OUTGOING" | "INCOMING" | "SELF"; saved: boolean; hasAvatar: boolean; avatarVersion: string;
};

export async function searchDirectory(query: DirectoryQuery) {
  const { session } = await requireActiveMemberPage();
  const me = session.user.id;
  enforceMemberDirectoryRateLimit(await checkRateLimit("memberSearch", me, "allow"));

  const conditions = [sql`s."status" = 'ACTIVE'`,
    // Visibility: hidden profiles are never listed; connections-only profiles only to connections.
    sql`(p."user_id" = ${me} OR p."profile_visibility" = 'MEMBERS' OR (p."profile_visibility" = 'CONNECTIONS' AND conn."status" = 'ACCEPTED'))`,
    sql`NOT EXISTS (SELECT 1 FROM "user_blocks" b WHERE (b."blocker_id" = ${me} AND b."blocked_id" = p."user_id")
        OR (b."blocker_id" = p."user_id" AND b."blocked_id" = ${me}))`];
  if (query.q) {
    const q = like(query.q);
    conditions.push(sql`(p."display_name_search" LIKE ${q} OR lower(p."company") LIKE ${q} OR lower(p."job_title") LIKE ${q}
      OR lower(p."industry") LIKE ${q} OR lower(p."headline") LIKE ${q}
      OR EXISTS (SELECT 1 FROM "profile_skills" ps JOIN "skills" sk ON sk."id" = ps."skill_id"
                 WHERE ps."user_id" = p."user_id" AND sk."name_key" LIKE ${q}))`);
  }
  if (query.cohort) conditions.push(sql`p."cohort_id" = ${query.cohort}`);
  if (query.year) conditions.push(sql`p."graduation_year" = ${query.year}`);
  if (query.enrollment) conditions.push(sql`p."enrollment_year" = ${query.enrollment}`);
  if (query.company) conditions.push(sql`lower(p."company") LIKE ${like(query.company)}`);
  if (query.industry) conditions.push(sql`lower(p."industry") LIKE ${like(query.industry)}`);
  if (query.title) conditions.push(sql`lower(p."job_title") LIKE ${like(query.title)}`);
  if (query.location) conditions.push(sql`lower(p."location") LIKE ${like(query.location)}`);
  if (query.country) conditions.push(sql`p."country_code" = ${query.country}`);
  if (query.status) conditions.push(sql`p."professional_status" = ${query.status}`);
  if (query.academic) conditions.push(sql`p."academic_status" = ${query.academic}`);
  if (query.mentorship) conditions.push(sql`p."mentorship" = ${query.mentorship}`);
  if (query.open === "internship") conditions.push(sql`p."open_to_internship"`);
  if (query.open === "pfe") conditions.push(sql`p."open_to_pfe"`);
  if (query.open === "employment") conditions.push(sql`p."open_to_employment"`);
  if (query.open === "collaboration") conditions.push(sql`p."open_to_collaboration"`);
  if (query.verified) conditions.push(sql`v."status" IN ('VERIFIED_STUDENT', 'VERIFIED_GRADUATE')`);
  if (query.saved) conditions.push(sql`sm."owner_id" IS NOT NULL`);
  if (query.skills) {
    // Every listed skill must match (AND), each by exact name.
    const keys = [...new Set(query.skills.split(",").map((s) => s.trim().toLocaleLowerCase("en-US")).filter(Boolean))].slice(0, 5);
    for (const key of keys) {
      conditions.push(sql`EXISTS (SELECT 1 FROM "profile_skills" ps JOIN "skills" sk ON sk."id" = ps."skill_id"
        WHERE ps."user_id" = p."user_id" AND sk."name_key" = ${key})`);
    }
  }
  const where = conditions.reduce((all, c) => sql`${all} AND ${c}`);
  const order = query.sort === "recent" ? sql`s."approved_at" DESC NULLS LAST, p."user_id"`
    : query.sort === "graduation" ? sql`p."graduation_year" DESC NULLS LAST, p."display_name_search", p."user_id"`
    : sql`p."display_name_search", p."user_id"`;
  const offset = (query.page - 1) * DIRECTORY_PAGE_SIZE;

  const rows = await sql`
    SELECT p."user_id", p."display_name", p."headline", p."job_title", p."company", p."location", p."country_code",
      p."graduation_year", c."label" AS "cohort_label", p."mentorship", p."open_to_internship", p."open_to_pfe",
      p."open_to_employment", p."open_to_collaboration", p."avatar_url", p."updated_at",
      (v."status" IN ('VERIFIED_STUDENT', 'VERIFIED_GRADUATE')) AS "verified",
      conn."status" AS "conn_status", conn."requested_by" AS "conn_requested_by", (sm."owner_id" IS NOT NULL) AS "saved",
      ARRAY(SELECT sk."name" FROM "profile_skills" ps JOIN "skills" sk ON sk."id" = ps."skill_id"
            WHERE ps."user_id" = p."user_id" ORDER BY ps."kind", sk."name" LIMIT 5) AS "skills"
    FROM "profiles" p
    JOIN "application_user_state" s ON s."user_id" = p."user_id"
    LEFT JOIN "cohorts" c ON c."id" = p."cohort_id"
    LEFT JOIN "member_verifications" v ON v."user_id" = p."user_id"
    LEFT JOIN "connections" conn ON conn."low_user_id" = LEAST(p."user_id" COLLATE "C", ${me}::text COLLATE "C")
      AND conn."high_user_id" = GREATEST(p."user_id" COLLATE "C", ${me}::text COLLATE "C")
    LEFT JOIN "saved_members" sm ON sm."owner_id" = ${me} AND sm."saved_user_id" = p."user_id"
    WHERE ${where}
    ORDER BY ${order}
    LIMIT ${DIRECTORY_PAGE_SIZE + 1} OFFSET ${offset}`;

  const members = rows.slice(0, DIRECTORY_PAGE_SIZE).map((r): DirectoryMember => ({
    userId: String(r.user_id), displayName: String(r.display_name), headline: r.headline ? String(r.headline) : null,
    jobTitle: r.job_title ? String(r.job_title) : null, company: r.company ? String(r.company) : null,
    location: r.location ? String(r.location) : null, countryCode: r.country_code ? String(r.country_code) : null,
    graduationYear: r.graduation_year == null ? null : Number(r.graduation_year), cohortLabel: r.cohort_label ? String(r.cohort_label) : null,
    skills: Array.isArray(r.skills) ? r.skills.map(String) : [], mentorship: r.mentorship ? String(r.mentorship) : null,
    openTo: [r.open_to_internship && "Internship", r.open_to_pfe && "PFE", r.open_to_employment && "Employment", r.open_to_collaboration && "Collaboration"].filter(Boolean) as string[],
    verified: Boolean(r.verified),
    connection: r.user_id === me ? "SELF" : r.conn_status === "ACCEPTED" ? "CONNECTED" : r.conn_status === "PENDING" ? (r.conn_requested_by === me ? "OUTGOING" : "INCOMING") : "NONE",
    saved: Boolean(r.saved), hasAvatar: Boolean(r.avatar_url), avatarVersion: new Date(String(r.updated_at)).toISOString(),
  }));
  return { members, hasMore: rows.length > DIRECTORY_PAGE_SIZE, page: query.page, mentorship: query.mentorship ?? "" };
}

/** Members approved most recently, for the directory's "recently joined" strip. */
export async function recentlyJoined(limit = 4) {
  const { session } = await requireActiveMemberPage();
  const me = session.user.id;
  const rows = await sql`
    SELECT p."user_id", p."display_name", p."headline", p."avatar_url", p."updated_at"
    FROM "application_user_state" s JOIN "profiles" p ON p."user_id" = s."user_id"
    WHERE s."status" = 'ACTIVE' AND p."profile_visibility" = 'MEMBERS' AND p."user_id" <> ${me}
      AND NOT EXISTS (SELECT 1 FROM "user_blocks" b WHERE (b."blocker_id" = ${me} AND b."blocked_id" = p."user_id")
        OR (b."blocker_id" = p."user_id" AND b."blocked_id" = ${me}))
    ORDER BY s."approved_at" DESC NULLS LAST LIMIT ${Math.min(Math.max(limit, 1), 12)}`;
  return rows.map((r) => ({ userId: String(r.user_id), displayName: String(r.display_name), headline: r.headline ? String(r.headline) : null,
    hasAvatar: Boolean(r.avatar_url), avatarVersion: new Date(String(r.updated_at)).toISOString() }));
}
