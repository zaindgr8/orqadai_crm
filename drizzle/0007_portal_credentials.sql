CREATE TABLE "portal_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"portal" text NOT NULL,
	"encrypted" text NOT NULL,
	"hint" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"note" text,
	"submitted_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "portal_credentials" ADD CONSTRAINT "portal_credentials_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_credentials" ADD CONSTRAINT "portal_credentials_submitted_by_id_users_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "portal_credentials_org_portal_idx" ON "portal_credentials" USING btree ("org_id","portal");--> statement-breakpoint
ALTER TABLE "portal_credentials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "portal_credentials" FROM anon, authenticated;
