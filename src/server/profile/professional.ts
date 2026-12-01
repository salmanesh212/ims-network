import "server-only";
import { createHash, randomUUID } from "node:crypto";

import { requireActiveMember } from "@/server/account-state";
import { requireActiveMemberPage } from "@/server/account-state/routing";
import { sql } from "@/server/db/sql";
import { loadRelation, NetworkActionError, requireRateLimit, type RelationSnapshot } from "@/server/network/relations";
import {
  canStartConversation,
  canViewContact,
  canViewProfile,
  type ContactVisibility,
  type MessagePermission,
  type ProfileVisibility,
} from "@/server/network/policy-core";

import {
  languageSchema,
  MAX_ENTRIES_PER_KIND,
  normalizeSkillKey,
  professionalSettingsSchema,
  profileEntrySchema,
  profileLinksSchema,
  skillListSchema,
} from "./professional-validation";

export { NetworkActionError as ProfileActionError };

export type ProfileEntry = {
  id: string; kind: string; title: string; organization: string | null; location: string | null;
  startYear: number | null; startMonth: number | null; endYear: number | null; endMonth: number | null;
  isCurrent: boolean; description: string | null; url: string | null;
};

export type ProfessionalProfile = {
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  program: string | null;
  academicStatus: string | null;
  enrollmentYear: number | null;
  graduationYear: number | null;
  cohortId: string | null;
  cohortLabel: string | null;
  industry: string | null;
  professionalStatus: string | null;
  jobTitle: string | null;
  company: string | null;
  location: string | null;
  countryCode: string | null;
  mentorship: string | null;
  openTo: { internship: boolean; pfe: boolean; employment: boolean; collaboration: boolean };
  verification: { status: string; verifiedCohortLabel: string | null };
  hasAvatar: boolean;
  avatarVersion: string;
  entries: ProfileEntry[];
  skills: { name: string; kind: "TECHNICAL" | "SOFT" }[];
  languages: { language: string; level: string }[];
  links: { kind: string; url: string }[] | null; // null = hidden by contact visibility
  settings: { profileVisibility: ProfileVisibility; contactVisibility: ContactVisibility; messagePermission: MessagePermission } | null; // owner only
};

export type ProfileView =
  | { access: "full"; profile: ProfessionalProfile; relation: RelationSnapshot; canMessage: boolean }
  | { access: "limited"; profile: Pick<ProfessionalProfile, "userId" | "displayName" | "hasAvatar" | "avatarVersion" | "headline">; relation: RelationSnapshot; canMessage: boolean };

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : v == null ? null : Number(v));

async function loadProfileRow(userId: string): Promise<Row | null> {
  const [row] = await sql`
    SELECT p."user_id", p."display_name", p."headline", p."bio", p."program", p."academic_status", p."enrollment_year",
      p."graduation_year", p."cohort_id", c."label" AS "cohort_label", p."industry", p."professional_status",
      p."job_title", p."company", p."location", p."country_code", p."mentorship", p."open_to_internship",
      p."open_to_pfe", p."open_to_employment", p."open_to_collaboration", p."profile_visibility",
      p."contact_visibility", p."message_permission", p."avatar_url", p."updated_at",
      COALESCE(v."status", 'UNVERIFIED') AS "verification_status", vc."label" AS "verified_cohort_label"
    FROM "profiles" p
    JOIN "application_user_state" s ON s."user_id" = p."user_id" AND s."status" = 'ACTIVE'
    LEFT JOIN "cohorts" c ON c."id" = p."cohort_id"
    LEFT JOIN "member_verifications" v ON v."user_id" = p."user_id"
    LEFT JOIN "cohorts" vc ON vc."id" = v."claimed_cohort_id" AND v."status" IN ('VERIFIED_STUDENT', 'VERIFIED_GRADUATE')
    WHERE p."user_id" = ${userId}
    LIMIT 1`;
  return row ?? null;
}

async function loadSections(userId: string, includeLinks: boolean) {
  const [entries, skills, languages, links] = await Promise.all([
    sql`SELECT "id", "kind", "title", "organization", "location", "start_year", "start_month", "end_year", "end_month",
          "is_current", "description", "url"
        FROM "profile_entries" WHERE "user_id" = ${userId}
        ORDER BY "is_current" DESC, COALESCE("end_year", 9999) DESC, COALESCE("end_month", 12) DESC,
          COALESCE("start_year", 0) DESC, "created_at" DESC
        LIMIT 120`,
    sql`SELECT s."name", ps."kind" FROM "profile_skills" ps JOIN "skills" s ON s."id" = ps."skill_id"
        WHERE ps."user_id" = ${userId} ORDER BY s."name" LIMIT 60`,
    sql`SELECT "language", "level" FROM "profile_languages" WHERE "user_id" = ${userId} ORDER BY "language" LIMIT 20`,
    includeLinks ? sql`SELECT "kind", "url" FROM "profile_links" WHERE "user_id" = ${userId} ORDER BY "kind"` : Promise.resolve(null),
  ]);
  return {
    entries: entries.map((e): ProfileEntry => ({
      id: String(e.id), kind: String(e.kind), title: String(e.title), organization: str(e.organization),
      location: str(e.location), startYear: num(e.start_year), startMonth: num(e.start_month), endYear: num(e.end_year),
      endMonth: num(e.end_month), isCurrent: Boolean(e.is_current), description: str(e.description), url: str(e.url),
    })),
    skills: skills.map((s) => ({ name: String(s.name), kind: s.kind === "SOFT" ? "SOFT" as const : "TECHNICAL" as const })),
    languages: languages.map((l) => ({ language: String(l.language), level: String(l.level) })),
    links: links ? links.map((l) => ({ kind: String(l.kind), url: String(l.url) })) : null,
  };
}

function toProfile(row: Row, sections: Awaited<ReturnType<typeof loadSections>>, owner: boolean): ProfessionalProfile {
  const updatedAt = row.updated_at instanceof Date ? row.updated_at : new Date(String(row.updated_at));
  return {
    userId: String(row.user_id), displayName: String(row.display_name), headline: str(row.headline), bio: str(row.bio),
    program: str(row.program), academicStatus: str(row.academic_status), enrollmentYear: num(row.enrollment_year),
    graduationYear: num(row.graduation_year), cohortId: str(row.cohort_id), cohortLabel: str(row.cohort_label),
    industry: str(row.industry), professionalStatus: str(row.professional_status), jobTitle: str(row.job_title),
    company: str(row.company), location: str(row.location), countryCode: str(row.country_code), mentorship: str(row.mentorship),
    openTo: { internship: Boolean(row.open_to_internship), pfe: Boolean(row.open_to_pfe), employment: Boolean(row.open_to_employment), collaboration: Boolean(row.open_to_collaboration) },
    verification: { status: String(row.verification_status), verifiedCohortLabel: str(row.verified_cohort_label) },
    hasAvatar: Boolean(row.avatar_url), avatarVersion: updatedAt.toISOString(),
    ...sections,
    settings: owner ? {
      profileVisibility: row.profile_visibility as ProfileVisibility,
      contactVisibility: row.contact_visibility as ContactVisibility,
      messagePermission: row.message_permission as MessagePermission,
    } : null,
  };
}

/** Profile as seen by the signed-in member. Returns null when hidden, blocked or inactive. */
export async function getProfileView(targetId: string, previewAs?: "member" | "connection"): Promise<ProfileView | null> {
  const { session, accountState } = await requireActiveMemberPage();
  if (typeof targetId !== "string" || targetId.length < 1 || targetId.length > 255) return null;
  const row = await loadProfileRow(targetId);
  if (!row) return null;
  // Owners can preview their own profile as another member or as a connection would see it.
  const preview = previewAs && targetId === session.user.id;
  const relation: RelationSnapshot = preview
    ? { self: false, blocked: false, blockedByViewer: false, saved: false, connected: previewAs === "connection", platformAdmin: false,
        connection: previewAs === "connection" ? { status: "ACCEPTED", requestedBy: targetId } : null }
    : await loadRelation(session.user.id, targetId, accountState.role === "ADMIN");
  const visibility = row.profile_visibility as ProfileVisibility;
  const canMessage = canStartConversation(row.message_permission as MessagePermission, relation);
  if (!canViewProfile(visibility, relation)) {
    if (relation.blocked || visibility === "HIDDEN") return null;
    const updatedAt = row.updated_at instanceof Date ? row.updated_at : new Date(String(row.updated_at));
    return { access: "limited", relation, canMessage, profile: {
      userId: targetId, displayName: String(row.display_name), headline: str(row.headline),
      hasAvatar: Boolean(row.avatar_url), avatarVersion: updatedAt.toISOString() } };
  }
  const includeLinks = canViewContact(row.contact_visibility as ContactVisibility, relation);
  const sections = await loadSections(targetId, includeLinks);
  return { access: "full", relation, canMessage, profile: toProfile(row, sections, relation.self) };
}

export async function getOwnProfessionalProfile(): Promise<ProfessionalProfile> {
  const { session } = await requireActiveMemberPage();
  const row = await loadProfileRow(session.user.id);
  if (!row) throw new Error("Own profile is unavailable.");
  return toProfile(row, await loadSections(session.user.id, true), true);
}

export async function listCohorts() {
  const rows = await sql`SELECT "id", "label", "enrollment_year", "graduation_year" FROM "cohorts"
    ORDER BY COALESCE("graduation_year", "enrollment_year") DESC NULLS LAST, "label" LIMIT 200`;
  return rows.map((c) => ({ id: String(c.id), label: String(c.label), enrollmentYear: num(c.enrollment_year), graduationYear: num(c.graduation_year) }));
}

// ------------------------------------------------------------------ Mutations

async function actor() {
  const { session } = await requireActiveMember();
  await requireRateLimit("profileProfessional", session.user.id);
  return session.user.id;
}

const bumpRevision = (userId: string) =>
  sql`UPDATE "profiles" SET "updated_at" = GREATEST(now(), "updated_at" + interval '1 millisecond') WHERE "user_id" = ${userId}`;

function invalid(message = "Please check the highlighted fields."): never {
  throw new NetworkActionError("INVALID_INPUT", message);
}

export async function updateProfessionalSettings(input: unknown) {
  const parsed = professionalSettingsSchema.safeParse(input);
  if (!parsed.success) invalid(parsed.error.issues[0]?.message);
  const userId = await actor();
  const v = parsed.data;
  const rows = await sql`
    UPDATE "profiles" SET
      "headline" = ${v.headline}, "academic_status" = ${v.academicStatus}, "enrollment_year" = ${v.enrollmentYear},
      "cohort_id" = (SELECT "id" FROM "cohorts" WHERE "id" = ${v.cohortId}), "industry" = ${v.industry},
      "professional_status" = ${v.professionalStatus}, "country_code" = ${v.countryCode},
      "open_to_internship" = ${v.openToInternship}, "open_to_pfe" = ${v.openToPfe},
      "open_to_employment" = ${v.openToEmployment}, "open_to_collaboration" = ${v.openToCollaboration},
      "profile_visibility" = ${v.profileVisibility}, "contact_visibility" = ${v.contactVisibility},
      "message_permission" = ${v.messagePermission},
      "updated_at" = GREATEST(now(), "updated_at" + interval '1 millisecond')
    WHERE "user_id" = ${userId} RETURNING "user_id"`;
  if (rows.length !== 1) invalid();
}

export async function saveProfileEntry(input: unknown) {
  const parsed = profileEntrySchema.safeParse(input);
  if (!parsed.success) invalid(parsed.error.issues[0]?.message);
  const userId = await actor();
  const e = parsed.data;
  if (e.id) {
    // Ownership is part of the WHERE clause: another member's id updates nothing.
    const rows = await sql`
      UPDATE "profile_entries" SET "kind" = ${e.kind}, "title" = ${e.title}, "organization" = ${e.organization},
        "location" = ${e.location}, "start_year" = ${e.startYear}, "start_month" = ${e.startMonth},
        "end_year" = ${e.endYear}, "end_month" = ${e.endMonth}, "is_current" = ${e.isCurrent},
        "description" = ${e.description}, "url" = ${e.url}, "updated_at" = now()
      WHERE "id" = ${e.id} AND "user_id" = ${userId} RETURNING "id"`;
    if (rows.length !== 1) throw new NetworkActionError("NOT_FOUND", "This entry no longer exists.");
  } else {
    const rows = await sql`
      INSERT INTO "profile_entries" ("id", "user_id", "kind", "title", "organization", "location", "start_year",
        "start_month", "end_year", "end_month", "is_current", "description", "url")
      SELECT ${randomUUID()}, ${userId}, ${e.kind}, ${e.title}, ${e.organization}, ${e.location}, ${e.startYear},
        ${e.startMonth}, ${e.endYear}, ${e.endMonth}, ${e.isCurrent}, ${e.description}, ${e.url}
      WHERE (SELECT count(*) FROM "profile_entries" WHERE "user_id" = ${userId} AND "kind" = ${e.kind}) < ${MAX_ENTRIES_PER_KIND}
      RETURNING "id"`;
    if (rows.length !== 1) throw new NetworkActionError("LIMIT", `You can add up to ${MAX_ENTRIES_PER_KIND} items per section.`);
  }
  await bumpRevision(userId);
}

export async function deleteProfileEntry(id: unknown) {
  if (typeof id !== "string" || id.length < 1 || id.length > 64) invalid();
  const userId = await actor();
  await sql`DELETE FROM "profile_entries" WHERE "id" = ${id} AND "user_id" = ${userId}`;
  await bumpRevision(userId);
}

export const skillId = (name: string) => "sk_" + createHash("md5").update(normalizeSkillKey(name)).digest("hex");

/** Replaces the member's skills of one kind. Keeps the legacy `skills` text in sync for older views. */
export async function setSkills(kind: unknown, list: unknown) {
  if (kind !== "TECHNICAL" && kind !== "SOFT") invalid();
  const parsed = skillListSchema.safeParse(typeof list === "string" ? list : "");
  if (!parsed.success) invalid(parsed.error.issues[0]?.message);
  const userId = await actor();
  const names = parsed.data;
  const ids = names.map(skillId);
  await sql.transaction([
    ...names.map((name) => sql`INSERT INTO "skills" ("id", "name", "name_key") VALUES (${skillId(name)}, ${name}, ${normalizeSkillKey(name)})
      ON CONFLICT ("name_key") DO NOTHING`),
    sql`DELETE FROM "profile_skills" WHERE "user_id" = ${userId} AND "kind" = ${kind} AND NOT ("skill_id" = ANY(${ids}::text[]))`,
    ...ids.map((id) => sql`INSERT INTO "profile_skills" ("user_id", "skill_id", "kind") VALUES (${userId}, ${id}, ${kind})
      ON CONFLICT ("user_id", "skill_id") DO UPDATE SET "kind" = EXCLUDED."kind"`),
    sql`UPDATE "profiles" SET "skills" = NULLIF(left((SELECT string_agg(s."name", ', ' ORDER BY s."name") FROM "profile_skills" ps
          JOIN "skills" s ON s."id" = ps."skill_id" WHERE ps."user_id" = ${userId} AND ps."kind" = 'TECHNICAL'), 240), ''),
        "updated_at" = GREATEST(now(), "updated_at" + interval '1 millisecond')
      WHERE "user_id" = ${userId}`,
  ]);
}

export async function setProfileLinks(input: unknown) {
  const parsed = profileLinksSchema.safeParse(input);
  if (!parsed.success) invalid(parsed.error.issues[0]?.message);
  const userId = await actor();
  const entries = Object.entries(parsed.data) as [string, string | null][];
  await sql.transaction([
    ...entries.map(([kind, url]) => url
      ? sql`INSERT INTO "profile_links" ("user_id", "kind", "url") VALUES (${userId}, ${kind}, ${url})
          ON CONFLICT ("user_id", "kind") DO UPDATE SET "url" = EXCLUDED."url"`
      : sql`DELETE FROM "profile_links" WHERE "user_id" = ${userId} AND "kind" = ${kind}`),
    bumpRevision(userId),
  ]);
}

export async function addLanguage(input: unknown) {
  const parsed = languageSchema.safeParse(input);
  if (!parsed.success) invalid(parsed.error.issues[0]?.message);
  const userId = await actor();
  const key = normalizeSkillKey(parsed.data.language);
  const rows = await sql`
    INSERT INTO "profile_languages" ("user_id", "language_key", "language", "level")
    SELECT ${userId}, ${key}, ${parsed.data.language}, ${parsed.data.level}
    WHERE (SELECT count(*) FROM "profile_languages" WHERE "user_id" = ${userId}) < 20
    ON CONFLICT ("user_id", "language_key") DO UPDATE SET "level" = EXCLUDED."level", "language" = EXCLUDED."language"
    RETURNING "language_key"`;
  if (rows.length !== 1) throw new NetworkActionError("LIMIT", "You can list up to 20 languages.");
  await bumpRevision(userId);
}

export async function removeLanguage(language: unknown) {
  if (typeof language !== "string" || language.length > 40) invalid();
  const userId = await actor();
  await sql`DELETE FROM "profile_languages" WHERE "user_id" = ${userId} AND "language_key" = ${normalizeSkillKey(language)}`;
  await bumpRevision(userId);
}
