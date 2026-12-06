ALTER TYPE "public"."activity_type" ADD VALUE 'brochure_view';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'brochure_view';--> statement-breakpoint
CREATE TABLE "brochure_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brochure_id" uuid NOT NULL,
	"device" text,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "brochures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"lead_id" uuid,
	"code" text NOT NULL,
	"reelly_project_id" integer NOT NULL,
	"project_name" text NOT NULL,
	"settings" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"last_viewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brochures_code_unique" UNIQUE("code")
);--> statement-breakpoint
ALTER TABLE "brochure_views" ADD CONSTRAINT "brochure_views_brochure_id_brochures_id_fk" FOREIGN KEY ("brochure_id") REFERENCES "public"."brochures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brochures" ADD CONSTRAINT "brochures_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brochures" ADD CONSTRAINT "brochures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brochures" ADD CONSTRAINT "brochures_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "brochure_views_brochure_idx" ON "brochure_views" USING btree ("brochure_id","viewed_at");--> statement-breakpoint
CREATE INDEX "brochures_user_project_idx" ON "brochures" USING btree ("user_id","reelly_project_id");--> statement-breakpoint
CREATE INDEX "brochures_lead_idx" ON "brochures" USING btree ("lead_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brochures_fingerprint_idx" ON "brochures" USING btree ("user_id","fingerprint");
--> statement-breakpoint
ALTER TABLE "brochures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "brochure_views" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "brochures", "brochure_views" FROM anon, authenticated;
