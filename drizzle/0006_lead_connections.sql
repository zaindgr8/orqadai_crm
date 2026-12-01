CREATE TYPE "public"."connection_kind" AS ENUM('lead_email', 'webhook', 'google_ads');--> statement-breakpoint
CREATE TABLE "lead_connection_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"org_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"summary" text NOT NULL,
	"lead_id" uuid,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "connection_kind" NOT NULL,
	"name" text NOT NULL,
	"source" "lead_source" DEFAULT 'other' NOT NULL,
	"token" text NOT NULL,
	"secret" text,
	"active" boolean DEFAULT true NOT NULL,
	"event_count" integer DEFAULT 0 NOT NULL,
	"last_event_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_connections_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "lead_connection_events" ADD CONSTRAINT "lead_connection_events_connection_id_lead_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."lead_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_connection_events" ADD CONSTRAINT "lead_connection_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_connection_events" ADD CONSTRAINT "lead_connection_events_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_connections" ADD CONSTRAINT "lead_connections_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_connections" ADD CONSTRAINT "lead_connections_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_connection_events_conn_idx" ON "lead_connection_events" USING btree ("connection_id","created_at");--> statement-breakpoint
CREATE INDEX "lead_connections_org_idx" ON "lead_connections" USING btree ("org_id");--> statement-breakpoint
ALTER TABLE "lead_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lead_connection_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "lead_connections", "lead_connection_events" FROM anon, authenticated;
