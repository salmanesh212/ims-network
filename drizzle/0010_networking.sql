CREATE TABLE "connections" (
	"low_user_id" text NOT NULL,
	"high_user_id" text NOT NULL,
	"requested_by" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	CONSTRAINT "connections_pk" PRIMARY KEY("low_user_id","high_user_id"),
	CONSTRAINT "connections_ordered_pair_chk" CHECK ("connections"."low_user_id" COLLATE "C" < "connections"."high_user_id" COLLATE "C"),
	CONSTRAINT "connections_requester_chk" CHECK ("connections"."requested_by" IN ("connections"."low_user_id", "connections"."high_user_id")),
	CONSTRAINT "connections_status_chk" CHECK ("connections"."status" IN ('PENDING','ACCEPTED')),
	CONSTRAINT "connections_message_chk" CHECK ("connections"."message" IS NULL OR char_length("connections"."message") <= 300)
);
--> statement-breakpoint
CREATE TABLE "saved_members" (
	"owner_id" text NOT NULL,
	"saved_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_members_pk" PRIMARY KEY("owner_id","saved_user_id"),
	CONSTRAINT "saved_members_not_self_chk" CHECK ("saved_members"."owner_id" <> "saved_members"."saved_user_id")
);
--> statement-breakpoint
CREATE TABLE "user_blocks" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "user_blocks_not_self_chk" CHECK ("user_blocks"."blocker_id" <> "user_blocks"."blocked_id")
);
--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_low_user_id_user_id_fk" FOREIGN KEY ("low_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_high_user_id_user_id_fk" FOREIGN KEY ("high_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_members" ADD CONSTRAINT "saved_members_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_members" ADD CONSTRAINT "saved_members_saved_user_id_user_id_fk" FOREIGN KEY ("saved_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_user_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_user_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connections_high_status_idx" ON "connections" USING btree ("high_user_id","status");--> statement-breakpoint
CREATE INDEX "connections_low_status_idx" ON "connections" USING btree ("low_user_id","status");--> statement-breakpoint
CREATE INDEX "user_blocks_blocked_idx" ON "user_blocks" USING btree ("blocked_id");--> statement-breakpoint
-- Directory search (Milestone 2): trigram indexes for prefix/substring matching.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profiles_display_name_search_trgm_idx" ON "profiles" USING gin ("display_name_search" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profiles_company_trgm_idx" ON "profiles" USING gin (lower("company") gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profiles_job_title_trgm_idx" ON "profiles" USING gin (lower("job_title") gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profiles_location_trgm_idx" ON "profiles" USING gin (lower("location") gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profiles_industry_trgm_idx" ON "profiles" USING gin (lower("industry") gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "skills_name_key_trgm_idx" ON "skills" USING gin ("name_key" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "application_user_state_active_approved_idx" ON "application_user_state" ("approved_at" DESC) WHERE "status" = 'ACTIVE';
