CREATE TABLE "cohorts" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"label_key" text NOT NULL,
	"enrollment_year" integer,
	"graduation_year" integer,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cohorts_label_len_chk" CHECK (char_length("cohorts"."label") BETWEEN 2 AND 60),
	CONSTRAINT "cohorts_years_chk" CHECK (("cohorts"."enrollment_year" IS NULL OR "cohorts"."enrollment_year" BETWEEN 1950 AND 2100)
    AND ("cohorts"."graduation_year" IS NULL OR "cohorts"."graduation_year" BETWEEN 1950 AND 2100)
    AND ("cohorts"."enrollment_year" IS NULL OR "cohorts"."graduation_year" IS NULL OR "cohorts"."graduation_year" >= "cohorts"."enrollment_year"))
);
--> statement-breakpoint
CREATE TABLE "member_verifications" (
	"user_id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'UNVERIFIED' NOT NULL,
	"claimed_cohort_id" text,
	"claimed_status" text,
	"evidence" text,
	"submitted_at" timestamp with time zone,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	CONSTRAINT "member_verifications_status_chk" CHECK ("member_verifications"."status" IN ('UNVERIFIED','PENDING','VERIFIED_STUDENT','VERIFIED_GRADUATE','REJECTED')),
	CONSTRAINT "member_verifications_claimed_chk" CHECK ("member_verifications"."claimed_status" IS NULL OR "member_verifications"."claimed_status" IN ('STUDENT','GRADUATE')),
	CONSTRAINT "member_verifications_evidence_chk" CHECK ("member_verifications"."evidence" IS NULL OR char_length("member_verifications"."evidence") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "profile_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"organization" text,
	"location" text,
	"start_year" integer,
	"start_month" integer,
	"end_year" integer,
	"end_month" integer,
	"is_current" boolean DEFAULT false NOT NULL,
	"description" text,
	"url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_entries_kind_chk" CHECK ("profile_entries"."kind" IN ('JOB','INTERNSHIP','PFE','EDUCATION','PROJECT','CERTIFICATION')),
	CONSTRAINT "profile_entries_title_chk" CHECK (char_length("profile_entries"."title") BETWEEN 1 AND 120),
	CONSTRAINT "profile_entries_months_chk" CHECK (("profile_entries"."start_month" IS NULL OR "profile_entries"."start_month" BETWEEN 1 AND 12) AND ("profile_entries"."end_month" IS NULL OR "profile_entries"."end_month" BETWEEN 1 AND 12)),
	CONSTRAINT "profile_entries_years_chk" CHECK (("profile_entries"."start_year" IS NULL OR "profile_entries"."start_year" BETWEEN 1950 AND 2100) AND ("profile_entries"."end_year" IS NULL OR "profile_entries"."end_year" BETWEEN 1950 AND 2100)),
	CONSTRAINT "profile_entries_url_chk" CHECK ("profile_entries"."url" IS NULL OR "profile_entries"."url" ~ '^https://')
);
--> statement-breakpoint
CREATE TABLE "profile_languages" (
	"user_id" text NOT NULL,
	"language_key" text NOT NULL,
	"language" text NOT NULL,
	"level" text NOT NULL,
	CONSTRAINT "profile_languages_pk" PRIMARY KEY("user_id","language_key"),
	CONSTRAINT "profile_languages_level_chk" CHECK ("profile_languages"."level" IN ('BASIC','INTERMEDIATE','FLUENT','NATIVE')),
	CONSTRAINT "profile_languages_len_chk" CHECK (char_length("profile_languages"."language") BETWEEN 2 AND 40)
);
--> statement-breakpoint
CREATE TABLE "profile_links" (
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"url" text NOT NULL,
	CONSTRAINT "profile_links_pk" PRIMARY KEY("user_id","kind"),
	CONSTRAINT "profile_links_kind_chk" CHECK ("profile_links"."kind" IN ('LINKEDIN','GITHUB','PORTFOLIO','OTHER')),
	CONSTRAINT "profile_links_url_chk" CHECK ("profile_links"."url" ~ '^https://' AND char_length("profile_links"."url") <= 300)
);
--> statement-breakpoint
CREATE TABLE "profile_skills" (
	"user_id" text NOT NULL,
	"skill_id" text NOT NULL,
	"kind" text DEFAULT 'TECHNICAL' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_skills_pk" PRIMARY KEY("user_id","skill_id"),
	CONSTRAINT "profile_skills_kind_chk" CHECK ("profile_skills"."kind" IN ('TECHNICAL','SOFT'))
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_name_len_chk" CHECK (char_length("skills"."name") BETWEEN 1 AND 40)
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "headline" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "academic_status" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "enrollment_year" integer;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "cohort_id" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "industry" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "professional_status" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "country_code" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "open_to_internship" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "open_to_pfe" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "open_to_employment" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "open_to_collaboration" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "profile_visibility" text DEFAULT 'MEMBERS' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "contact_visibility" text DEFAULT 'CONNECTIONS' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "message_permission" text DEFAULT 'MEMBERS' NOT NULL;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_verifications" ADD CONSTRAINT "member_verifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_verifications" ADD CONSTRAINT "member_verifications_claimed_cohort_id_cohorts_id_fk" FOREIGN KEY ("claimed_cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_verifications" ADD CONSTRAINT "member_verifications_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_entries" ADD CONSTRAINT "profile_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_languages" ADD CONSTRAINT "profile_languages_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cohorts_label_key_uq" ON "cohorts" USING btree ("label_key");--> statement-breakpoint
CREATE INDEX "member_verifications_status_idx" ON "member_verifications" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "profile_entries_user_kind_idx" ON "profile_entries" USING btree ("user_id","kind");--> statement-breakpoint
CREATE INDEX "profile_skills_skill_user_idx" ON "profile_skills" USING btree ("skill_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skills_name_key_uq" ON "skills" USING btree ("name_key");--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profiles_cohort_idx" ON "profiles" USING btree ("cohort_id");--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_academic_status_chk" CHECK ("profiles"."academic_status" IS NULL OR "profiles"."academic_status" IN ('STUDENT','GRADUATE'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_professional_status_chk" CHECK ("profiles"."professional_status" IS NULL OR "profiles"."professional_status" IN ('EMPLOYED','SELF_EMPLOYED','SEEKING','STUDYING','OTHER'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_country_code_chk" CHECK ("profiles"."country_code" IS NULL OR "profiles"."country_code" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_enrollment_year_chk" CHECK ("profiles"."enrollment_year" IS NULL OR "profiles"."enrollment_year" BETWEEN 1950 AND 2100);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_visibility_chk" CHECK ("profiles"."profile_visibility" IN ('MEMBERS','CONNECTIONS','HIDDEN'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_contact_visibility_chk" CHECK ("profiles"."contact_visibility" IN ('MEMBERS','CONNECTIONS','PRIVATE'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_message_permission_chk" CHECK ("profiles"."message_permission" IN ('MEMBERS','CONNECTIONS'));--> statement-breakpoint
-- Backfill: free-text profiles.skills (comma separated) into structured skills.
-- Skill ids are deterministic ('sk_' || md5(name_key)) and shared with the application.
INSERT INTO "skills" ("id", "name", "name_key")
SELECT DISTINCT ON (x.k) 'sk_' || md5(x.k), x.n, x.k
FROM (
  SELECT btrim(s) AS n, lower(btrim(s)) AS k
  FROM "profiles", unnest(string_to_array("profiles"."skills", ',')) AS s
  WHERE "profiles"."skills" IS NOT NULL
) AS x
WHERE char_length(x.n) BETWEEN 1 AND 40
ORDER BY x.k, x.n
ON CONFLICT ("name_key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "profile_skills" ("user_id", "skill_id", "kind")
SELECT DISTINCT p."user_id", 'sk_' || md5(lower(btrim(s))), 'TECHNICAL'
FROM "profiles" AS p, unnest(string_to_array(p."skills", ',')) AS s
WHERE p."skills" IS NOT NULL AND char_length(btrim(s)) BETWEEN 1 AND 40
ON CONFLICT DO NOTHING;
