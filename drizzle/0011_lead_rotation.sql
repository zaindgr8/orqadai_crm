CREATE TYPE "public"."rotation_fallback" AS ENUM('escalate', 'pool', 'stay');--> statement-breakpoint
CREATE TYPE "public"."rotation_mode" AS ENUM('circulate', 'escalate', 'pool');--> statement-breakpoint
CREATE TYPE "public"."stale_action" AS ENUM('remind', 'pool');--> statement-breakpoint
CREATE TABLE "lead_rotation" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"minutes" integer DEFAULT 15 NOT NULL,
	"mode" "rotation_mode" DEFAULT 'circulate' NOT NULL,
	"max_hops" integer DEFAULT 3 NOT NULL,
	"fallback" "rotation_fallback" DEFAULT 'pool' NOT NULL,
	"escalate_to_id" uuid,
	"work_hours_only" boolean DEFAULT true NOT NULL,
	"work_start" integer DEFAULT 9 NOT NULL,
	"work_end" integer DEFAULT 21 NOT NULL,
	"stale_days" integer,
	"stale_action" "stale_action" DEFAULT 'remind' NOT NULL,
	"last_run_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "assigned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "rotation_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "rotation_done" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "pooled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lead_rotation" ADD CONSTRAINT "lead_rotation_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_rotation" ADD CONSTRAINT "lead_rotation_escalate_to_id_users_id_fk" FOREIGN KEY ("escalate_to_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_org_pool_idx" ON "leads" USING btree ("org_id","pooled_at");--> statement-breakpoint
-- Leads that existed before rotation are left alone: rotation only applies to
-- leads assigned from now on, so switching it on never reshuffles old leads.
UPDATE "leads" SET "assigned_at" = "created_at", "rotation_done" = true;--> statement-breakpoint
ALTER TABLE "lead_rotation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "lead_rotation" FROM anon, authenticated;
