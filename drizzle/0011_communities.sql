CREATE TABLE "group_memberships" (
	"group_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'MEMBER' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_memberships_pk" PRIMARY KEY("group_id","user_id"),
	CONSTRAINT "group_memberships_role_chk" CHECK ("group_memberships"."role" IN ('OWNER','ADMIN','MODERATOR','MEMBER')),
	CONSTRAINT "group_memberships_status_chk" CHECK ("group_memberships"."status" IN ('ACTIVE','PENDING','BANNED'))
);
--> statement-breakpoint
CREATE TABLE "group_post_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"post_id" text NOT NULL,
	"reporter_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_post_reports_reason_chk" CHECK ("group_post_reports"."reason" IN ('SPAM','HARASSMENT','OTHER')),
	CONSTRAINT "group_post_reports_status_chk" CHECK ("group_post_reports"."status" IN ('OPEN','DISMISSED','REMOVED'))
);
--> statement-breakpoint
CREATE TABLE "group_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"author_id" text NOT NULL,
	"kind" text DEFAULT 'DISCUSSION' NOT NULL,
	"title" text,
	"body" text NOT NULL,
	"event_at" timestamp with time zone,
	"event_location" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "group_posts_kind_chk" CHECK ("group_posts"."kind" IN ('DISCUSSION','ANNOUNCEMENT','EVENT')),
	CONSTRAINT "group_posts_body_chk" CHECK (char_length(btrim("group_posts"."body")) BETWEEN 1 AND 4000),
	CONSTRAINT "group_posts_title_chk" CHECK ("group_posts"."title" IS NULL OR char_length("group_posts"."title") <= 120),
	CONSTRAINT "group_posts_event_chk" CHECK ("group_posts"."kind" <> 'EVENT' OR "group_posts"."event_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"kind" text NOT NULL,
	"visibility" text DEFAULT 'PUBLIC' NOT NULL,
	"cohort_id" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "groups_slug_chk" CHECK ("groups"."slug" ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
	CONSTRAINT "groups_name_chk" CHECK (char_length("groups"."name") BETWEEN 3 AND 80),
	CONSTRAINT "groups_description_chk" CHECK ("groups"."description" IS NULL OR char_length("groups"."description") <= 1000),
	CONSTRAINT "groups_kind_chk" CHECK ("groups"."kind" IN ('COHORT','INTEREST')),
	CONSTRAINT "groups_visibility_chk" CHECK ("groups"."visibility" IN ('PUBLIC','PRIVATE')),
	CONSTRAINT "groups_cohort_kind_chk" CHECK (("groups"."kind" = 'COHORT') = ("groups"."cohort_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "group_memberships" ADD CONSTRAINT "group_memberships_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_memberships" ADD CONSTRAINT "group_memberships_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_post_reports" ADD CONSTRAINT "group_post_reports_post_id_group_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."group_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_post_reports" ADD CONSTRAINT "group_post_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_posts" ADD CONSTRAINT "group_posts_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_posts" ADD CONSTRAINT "group_posts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_posts" ADD CONSTRAINT "group_posts_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_memberships_user_idx" ON "group_memberships" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "group_memberships_group_status_idx" ON "group_memberships" USING btree ("group_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "group_memberships_one_owner_uq" ON "group_memberships" USING btree ("group_id") WHERE "group_memberships"."role" = 'OWNER';--> statement-breakpoint
CREATE UNIQUE INDEX "group_post_reports_reporter_post_uq" ON "group_post_reports" USING btree ("reporter_id","post_id");--> statement-breakpoint
CREATE INDEX "group_post_reports_status_idx" ON "group_post_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "group_posts_group_created_idx" ON "group_posts" USING btree ("group_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "groups_slug_uq" ON "groups" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "groups_cohort_uq" ON "groups" USING btree ("cohort_id") WHERE "groups"."cohort_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "groups_kind_idx" ON "groups" USING btree ("kind","archived_at");