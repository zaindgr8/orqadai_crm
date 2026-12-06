CREATE TYPE "public"."deal_stage" AS ENUM('booked', 'invoiced', 'collected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."deal_type" AS ENUM('sale', 'off_plan', 'rent');--> statement-breakpoint
CREATE TABLE "deals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"lead_id" uuid,
	"agent_id" uuid,
	"project_id" uuid,
	"listing_id" uuid,
	"title" text NOT NULL,
	"type" "deal_type" DEFAULT 'sale' NOT NULL,
	"stage" "deal_stage" DEFAULT 'booked' NOT NULL,
	"deal_value" integer NOT NULL,
	"commission_bps" integer DEFAULT 200 NOT NULL,
	"commission" integer NOT NULL,
	"agent_share_pct" integer DEFAULT 50 NOT NULL,
	"co_broker" text,
	"co_broker_share_pct" integer DEFAULT 0 NOT NULL,
	"invoice_no" text,
	"notes" text,
	"booked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"invoiced_at" timestamp with time zone,
	"collected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deals_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "deals_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "deals_agent_id_users_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "deals_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "deals_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "deals_org_stage_idx" ON "deals" USING btree ("org_id","stage");--> statement-breakpoint
CREATE INDEX "deals_org_agent_idx" ON "deals" USING btree ("org_id","agent_id","booked_at");--> statement-breakpoint
ALTER TABLE "deals" ENABLE ROW LEVEL SECURITY;
