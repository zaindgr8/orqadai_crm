CREATE TYPE "public"."meta_connection_kind" AS ENUM('facebook_page', 'whatsapp');
CREATE TYPE "public"."meta_connection_status" AS ENUM('pending', 'connected', 'failed');
CREATE TYPE "public"."whatsapp_direction" AS ENUM('in', 'out');
CREATE TYPE "public"."whatsapp_message_status" AS ENUM('sent', 'delivered', 'read', 'failed');
--> statement-breakpoint
CREATE TABLE "meta_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "meta_connection_kind" NOT NULL,
	"name" text NOT NULL,
	"external_id" text NOT NULL,
	"waba_id" text,
	"phone_number" text,
	"encrypted_token" text NOT NULL,
	"hint" text NOT NULL,
	"status" "meta_connection_status" DEFAULT 'pending' NOT NULL,
	"webhook_subscribed" boolean DEFAULT false NOT NULL,
	"event_count" integer DEFAULT 0 NOT NULL,
	"last_event_at" timestamp with time zone,
	"connected_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meta_connections_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "meta_connections_connected_by_id_users_id_fk" FOREIGN KEY ("connected_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE "whatsapp_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"lead_id" uuid,
	"direction" "whatsapp_direction" NOT NULL,
	"wa_message_id" text,
	"phone" text NOT NULL,
	"body" text,
	"type" text DEFAULT 'text' NOT NULL,
	"template_name" text,
	"status" "whatsapp_message_status" DEFAULT 'sent' NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_messages_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "whatsapp_messages_connection_id_meta_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."meta_connections"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "whatsapp_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE "meta_connection_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid,
	"org_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"summary" text NOT NULL,
	"lead_id" uuid,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meta_connection_events_connection_id_meta_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."meta_connections"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "meta_connection_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "meta_connection_events_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "meta_connections_org_idx" ON "meta_connections" USING btree ("org_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "meta_connections_org_kind_external_idx" ON "meta_connections" USING btree ("org_id","kind","external_id");
--> statement-breakpoint
CREATE INDEX "whatsapp_messages_org_lead_idx" ON "whatsapp_messages" USING btree ("org_id","lead_id","created_at");
--> statement-breakpoint
CREATE INDEX "whatsapp_messages_org_phone_idx" ON "whatsapp_messages" USING btree ("org_id","phone","created_at");
--> statement-breakpoint
CREATE INDEX "meta_connection_events_org_idx" ON "meta_connection_events" USING btree ("org_id","created_at");
