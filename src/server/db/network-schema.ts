// IMS Network evolution schema (docs/ims-evolution/02_TARGET_ARCHITECTURE.md).
// Must not import ./schema to avoid a cycle; only the auth schema.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

// ---------------------------------------------------------------- Milestone 1

// Academic promotions are data, never hard-coded. Created by administrators.
export const cohorts = pgTable("cohorts", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  labelKey: text("label_key").notNull(),
  enrollmentYear: integer("enrollment_year"),
  graduationYear: integer("graduation_year"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("cohorts_label_key_uq").on(t.labelKey),
  check("cohorts_label_len_chk", sql`char_length(${t.label}) BETWEEN 2 AND 60`),
  check("cohorts_years_chk", sql`(${t.enrollmentYear} IS NULL OR ${t.enrollmentYear} BETWEEN 1950 AND 2100)
    AND (${t.graduationYear} IS NULL OR ${t.graduationYear} BETWEEN 1950 AND 2100)
    AND (${t.enrollmentYear} IS NULL OR ${t.graduationYear} IS NULL OR ${t.graduationYear} >= ${t.enrollmentYear})`),
]);

// Experiences, internships, PFE, education, projects and certifications share
// one structured shape; `kind` selects the section.
export const PROFILE_ENTRY_KINDS = ["JOB", "INTERNSHIP", "PFE", "EDUCATION", "PROJECT", "CERTIFICATION"] as const;
export type ProfileEntryKind = (typeof PROFILE_ENTRY_KINDS)[number];

export const profileEntries = pgTable("profile_entries", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  organization: text("organization"),
  location: text("location"),
  startYear: integer("start_year"),
  startMonth: integer("start_month"),
  endYear: integer("end_year"),
  endMonth: integer("end_month"),
  isCurrent: boolean("is_current").default(false).notNull(),
  description: text("description"),
  url: text("url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("profile_entries_user_kind_idx").on(t.userId, t.kind),
  check("profile_entries_kind_chk", sql`${t.kind} IN ('JOB','INTERNSHIP','PFE','EDUCATION','PROJECT','CERTIFICATION')`),
  check("profile_entries_title_chk", sql`char_length(${t.title}) BETWEEN 1 AND 120`),
  check("profile_entries_months_chk", sql`(${t.startMonth} IS NULL OR ${t.startMonth} BETWEEN 1 AND 12) AND (${t.endMonth} IS NULL OR ${t.endMonth} BETWEEN 1 AND 12)`),
  check("profile_entries_years_chk", sql`(${t.startYear} IS NULL OR ${t.startYear} BETWEEN 1950 AND 2100) AND (${t.endYear} IS NULL OR ${t.endYear} BETWEEN 1950 AND 2100)`),
  check("profile_entries_url_chk", sql`${t.url} IS NULL OR ${t.url} ~ '^https://'`),
]);

export const skills = pgTable("skills", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  nameKey: text("name_key").notNull(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("skills_name_key_uq").on(t.nameKey),
  check("skills_name_len_chk", sql`char_length(${t.name}) BETWEEN 1 AND 40`),
]);

export const profileSkills = pgTable("profile_skills", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  skillId: text("skill_id").notNull().references(() => skills.id, { onDelete: "cascade" }),
  kind: text("kind").default("TECHNICAL").notNull(),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ name: "profile_skills_pk", columns: [t.userId, t.skillId] }),
  index("profile_skills_skill_user_idx").on(t.skillId, t.userId),
  check("profile_skills_kind_chk", sql`${t.kind} IN ('TECHNICAL','SOFT')`),
]);

export const profileLanguages = pgTable("profile_languages", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  languageKey: text("language_key").notNull(),
  language: text("language").notNull(),
  level: text("level").notNull(),
}, (t) => [
  primaryKey({ name: "profile_languages_pk", columns: [t.userId, t.languageKey] }),
  check("profile_languages_level_chk", sql`${t.level} IN ('BASIC','INTERMEDIATE','FLUENT','NATIVE')`),
  check("profile_languages_len_chk", sql`char_length(${t.language}) BETWEEN 2 AND 40`),
]);

export const profileLinks = pgTable("profile_links", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  url: text("url").notNull(),
}, (t) => [
  primaryKey({ name: "profile_links_pk", columns: [t.userId, t.kind] }),
  check("profile_links_kind_chk", sql`${t.kind} IN ('LINKEDIN','GITHUB','PORTFOLIO','OTHER')`),
  check("profile_links_url_chk", sql`${t.url} ~ '^https://' AND char_length(${t.url}) <= 300`),
]);

// Academic verification is separate from account approval (ADR 0006 keeps
// approval as the access gate). Self-declared data never grants a verified status.
export const memberVerifications = pgTable("member_verifications", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  status: text("status").default("UNVERIFIED").notNull(),
  claimedCohortId: text("claimed_cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
  claimedStatus: text("claimed_status"),
  evidence: text("evidence"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
}, (t) => [
  index("member_verifications_status_idx").on(t.status, t.submittedAt),
  check("member_verifications_status_chk", sql`${t.status} IN ('UNVERIFIED','PENDING','VERIFIED_STUDENT','VERIFIED_GRADUATE','REJECTED')`),
  check("member_verifications_claimed_chk", sql`${t.claimedStatus} IS NULL OR ${t.claimedStatus} IN ('STUDENT','GRADUATE')`),
  check("member_verifications_evidence_chk", sql`${t.evidence} IS NULL OR char_length(${t.evidence}) <= 1000`),
]);

// ---------------------------------------------------------- Milestones 2 & 3

// One row per canonical member pair (same ordering rule as conversations).
// Declined, cancelled and removed connections delete the row.
export const connections = pgTable("connections", {
  lowUserId: text("low_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  highUserId: text("high_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  requestedBy: text("requested_by").notNull(),
  status: text("status").default("PENDING").notNull(),
  message: text("message"),
  createdAt: createdAt(),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
}, (t) => [
  primaryKey({ name: "connections_pk", columns: [t.lowUserId, t.highUserId] }),
  index("connections_high_status_idx").on(t.highUserId, t.status),
  index("connections_low_status_idx").on(t.lowUserId, t.status),
  check("connections_ordered_pair_chk", sql`${t.lowUserId} COLLATE "C" < ${t.highUserId} COLLATE "C"`),
  check("connections_requester_chk", sql`${t.requestedBy} IN (${t.lowUserId}, ${t.highUserId})`),
  check("connections_status_chk", sql`${t.status} IN ('PENDING','ACCEPTED')`),
  check("connections_message_chk", sql`${t.message} IS NULL OR char_length(${t.message}) <= 300`),
]);

export const userBlocks = pgTable("user_blocks", {
  blockerId: text("blocker_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  blockedId: text("blocked_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ name: "user_blocks_pk", columns: [t.blockerId, t.blockedId] }),
  index("user_blocks_blocked_idx").on(t.blockedId),
  check("user_blocks_not_self_chk", sql`${t.blockerId} <> ${t.blockedId}`),
]);

export const savedMembers = pgTable("saved_members", {
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  savedUserId: text("saved_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ name: "saved_members_pk", columns: [t.ownerId, t.savedUserId] }),
  check("saved_members_not_self_chk", sql`${t.ownerId} <> ${t.savedUserId}`),
]);

// ---------------------------------------------------------------- Milestone 4

export const groups = pgTable("groups", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  kind: text("kind").notNull(),
  visibility: text("visibility").default("PUBLIC").notNull(),
  cohortId: text("cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("groups_slug_uq").on(t.slug),
  uniqueIndex("groups_cohort_uq").on(t.cohortId).where(sql`${t.cohortId} IS NOT NULL`),
  index("groups_kind_idx").on(t.kind, t.archivedAt),
  check("groups_slug_chk", sql`${t.slug} ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'`),
  check("groups_name_chk", sql`char_length(${t.name}) BETWEEN 3 AND 80`),
  check("groups_description_chk", sql`${t.description} IS NULL OR char_length(${t.description}) <= 1000`),
  check("groups_kind_chk", sql`${t.kind} IN ('COHORT','INTEREST')`),
  check("groups_visibility_chk", sql`${t.visibility} IN ('PUBLIC','PRIVATE')`),
  check("groups_cohort_kind_chk", sql`(${t.kind} = 'COHORT') = (${t.cohortId} IS NOT NULL)`),
]);

export const groupMemberships = pgTable("group_memberships", {
  groupId: text("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role").default("MEMBER").notNull(),
  status: text("status").default("ACTIVE").notNull(),
  joinedAt: createdAt(),
}, (t) => [
  primaryKey({ name: "group_memberships_pk", columns: [t.groupId, t.userId] }),
  index("group_memberships_user_idx").on(t.userId, t.status),
  index("group_memberships_group_status_idx").on(t.groupId, t.status),
  uniqueIndex("group_memberships_one_owner_uq").on(t.groupId).where(sql`${t.role} = 'OWNER'`),
  check("group_memberships_role_chk", sql`${t.role} IN ('OWNER','ADMIN','MODERATOR','MEMBER')`),
  check("group_memberships_status_chk", sql`${t.status} IN ('ACTIVE','PENDING','BANNED')`),
]);

export const groupPosts = pgTable("group_posts", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").default("DISCUSSION").notNull(),
  title: text("title"),
  body: text("body").notNull(),
  eventAt: timestamp("event_at", { withTimezone: true }),
  eventLocation: text("event_location"),
  createdAt: createdAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by").references(() => user.id, { onDelete: "set null" }),
}, (t) => [
  index("group_posts_group_created_idx").on(t.groupId, t.createdAt.desc()),
  check("group_posts_kind_chk", sql`${t.kind} IN ('DISCUSSION','ANNOUNCEMENT','EVENT')`),
  check("group_posts_body_chk", sql`char_length(btrim(${t.body})) BETWEEN 1 AND 4000`),
  check("group_posts_title_chk", sql`${t.title} IS NULL OR char_length(${t.title}) <= 120`),
  check("group_posts_event_chk", sql`${t.kind} <> 'EVENT' OR ${t.eventAt} IS NOT NULL`),
]);

export const groupPostReports = pgTable("group_post_reports", {
  id: text("id").primaryKey(),
  postId: text("post_id").notNull().references(() => groupPosts.id, { onDelete: "cascade" }),
  reporterId: text("reporter_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  status: text("status").default("OPEN").notNull(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("group_post_reports_reporter_post_uq").on(t.reporterId, t.postId),
  index("group_post_reports_status_idx").on(t.status, t.createdAt),
  check("group_post_reports_reason_chk", sql`${t.reason} IN ('SPAM','HARASSMENT','OTHER')`),
  check("group_post_reports_status_chk", sql`${t.status} IN ('OPEN','DISMISSED','REMOVED')`),
]);
