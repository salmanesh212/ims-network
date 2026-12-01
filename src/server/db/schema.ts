import {
  boolean,
  check,
  uniqueIndex,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";
import { user } from "./auth-schema";
import { messages } from "./messaging-schema";
import { cohorts } from "./network-schema";

export * from "./auth-schema";
export * from "./messaging-schema";

export const ACCOUNT_STATUS_VALUES = [
  "UNVERIFIED",
  "PENDING_APPROVAL",
  "ACTIVE",
  "REJECTED",
  "SUSPENDED",
] as const;

export const ACCOUNT_ROLE_VALUES = [
  "MEMBER",
  "ADMIN",
] as const;

export const accountStatus = pgEnum(
  "account_status",
  ACCOUNT_STATUS_VALUES,
);

export const accountRole = pgEnum(
  "account_role",
  ACCOUNT_ROLE_VALUES,
);

export type AccountStatus =
  (typeof ACCOUNT_STATUS_VALUES)[number];

export type AccountRole =
  (typeof ACCOUNT_ROLE_VALUES)[number];

export const applicationUserState = pgTable(
  "application_user_state",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, {
        onDelete: "cascade",
      }),

    status: accountStatus("status")
      .default("UNVERIFIED")
      .notNull(),

    role: accountRole("role")
      .default("MEMBER")
      .notNull(),

    approvedAt: timestamp("approved_at", {
      withTimezone: true,
    }),

    approvedBy: text("approved_by").references(
      () => user.id,
      {
        onDelete: "set null",
      },
    ),

    rejectedAt: timestamp("rejected_at", {
      withTimezone: true,
    }),

    rejectionReason: text("rejection_reason"),

    suspendedAt: timestamp("suspended_at", {
      withTimezone: true,
    }),

    suspensionReason: text("suspension_reason"),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("application_user_state_status_idx").on(
      table.status,
    ),
    index("application_user_state_role_idx").on(
      table.role,
    ),
  ],
);

export type AuditMetadata = Record<
  string,
  string | number | boolean | null
>;

export const auditLog = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),

    actorUserId: text("actor_user_id").references(
      () => user.id,
      {
        onDelete: "set null",
      },
    ),

    action: text("action").notNull(),

    targetType: text("target_type").notNull(),

    targetId: text("target_id").notNull(),

    metadata: jsonb("metadata").$type<AuditMetadata>(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_logs_actor_user_id_idx").on(
      table.actorUserId,
    ),
    index("audit_logs_target_idx").on(
      table.targetType,
      table.targetId,
    ),
    index("audit_logs_created_at_idx").on(
      table.createdAt,
    ),
  ],
);


export const profiles = pgTable(
  "profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, {
        onDelete: "cascade",
      }),

    displayName: text("display_name")
      .notNull(),

    displayNameSearch: text(
      "display_name_search",
    ).notNull(),

    program: text("program"),

    programSearch: text(
      "program_search",
    ),

    department: text("department"),

    departmentSearch: text(
      "department_search",
    ),

    graduationYear: integer(
      "graduation_year",
    ),

    bio: text("bio"),
    jobTitle: text("job_title"),
    company: text("company"),
    location: text("location"),
    skills: text("skills"),
    mentorship: text("mentorship"),

    // Milestone 1 — professional profile (migration 0009).
    headline: text("headline"),
    academicStatus: text("academic_status"),
    enrollmentYear: integer("enrollment_year"),
    cohortId: text("cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
    industry: text("industry"),
    professionalStatus: text("professional_status"),
    countryCode: text("country_code"),
    openToInternship: boolean("open_to_internship").default(false).notNull(),
    openToPfe: boolean("open_to_pfe").default(false).notNull(),
    openToEmployment: boolean("open_to_employment").default(false).notNull(),
    openToCollaboration: boolean("open_to_collaboration").default(false).notNull(),
    profileVisibility: text("profile_visibility").default("MEMBERS").notNull(),
    contactVisibility: text("contact_visibility").default("CONNECTIONS").notNull(),
    messagePermission: text("message_permission").default("MEMBERS").notNull(),

    avatarUrl: text("avatar_url"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("profiles_display_name_search_idx").on(
      table.displayNameSearch,
    ),

    index("profiles_program_search_idx").on(
      table.programSearch,
    ),

    index("profiles_department_search_idx").on(
      table.departmentSearch,
    ),

    index("profiles_graduation_year_idx").on(
      table.graduationYear,
    ),

    index("profiles_cohort_idx").on(table.cohortId),
    check("profiles_academic_status_chk", sql`${table.academicStatus} IS NULL OR ${table.academicStatus} IN ('STUDENT','GRADUATE')`),
    check("profiles_professional_status_chk", sql`${table.professionalStatus} IS NULL OR ${table.professionalStatus} IN ('EMPLOYED','SELF_EMPLOYED','SEEKING','STUDYING','OTHER')`),
    check("profiles_country_code_chk", sql`${table.countryCode} IS NULL OR ${table.countryCode} ~ '^[A-Z]{2}$'`),
    check("profiles_enrollment_year_chk", sql`${table.enrollmentYear} IS NULL OR ${table.enrollmentYear} BETWEEN 1950 AND 2100`),
    check("profiles_visibility_chk", sql`${table.profileVisibility} IN ('MEMBERS','CONNECTIONS','HIDDEN')`),
    check("profiles_contact_visibility_chk", sql`${table.contactVisibility} IN ('MEMBERS','CONNECTIONS','PRIVATE')`),
    check("profiles_message_permission_chk", sql`${table.messagePermission} IN ('MEMBERS','CONNECTIONS')`),
  ],
);

export const moderationReviewers = pgTable("moderation_reviewers", {
  userId: text("user_id").primaryKey().references(() => user.id, {onDelete:"cascade"}),
  grantedAt: timestamp("granted_at", {withTimezone:true}).defaultNow().notNull(),
});
export const messageReports = pgTable("message_reports", {
  id: text("id").primaryKey(),
  reporterId: text("reporter_id").notNull().references(() => user.id, {onDelete:"cascade"}),
  messageId: text("message_id").notNull().references(() => messages.id, {onDelete:"cascade"}),
  category: text("category").notNull(),
  status: text("status").default("OPEN").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at",{withTimezone:true}),
}, t=>[uniqueIndex("message_reports_reporter_message_uq").on(t.reporterId,t.messageId),index("message_reports_status_created_idx").on(t.status,t.createdAt),index("message_reports_reporter_created_idx").on(t.reporterId,t.createdAt),check("message_reports_category_chk",sql`${t.category} IN ('SPAM','HARASSMENT','OTHER')`),check("message_reports_status_chk",sql`${t.status} IN ('OPEN','DISMISSED','ESCALATED')`)]);

export * from "./network-schema";
