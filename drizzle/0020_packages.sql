ALTER TYPE "public"."org_status" ADD VALUE 'rejected';--> statement-breakpoint
CREATE TABLE "org_plans" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"package_id" uuid,
	"reject_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"products" text[] DEFAULT ARRAY['crm']::text[] NOT NULL,
	"engage_modules" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"auto_listing" boolean DEFAULT false NOT NULL,
	"seats" integer DEFAULT 10 NOT NULL,
	"months" integer DEFAULT 12,
	"annual_price" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_plans" ADD CONSTRAINT "org_plans_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_plans" ADD CONSTRAINT "org_plans_package_id_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."packages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "packages" FROM anon, authenticated;--> statement-breakpoint
ALTER TABLE "org_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "org_plans" FROM anon, authenticated;--> statement-breakpoint
INSERT INTO "packages" ("name", "products", "engage_modules", "created_at") VALUES
	('CRM', ARRAY['crm'], ARRAY[]::text[], now()),
	('Engage', ARRAY['engage'], ARRAY['whatsapp', 'calls'], now() + interval '1 second'),
	('CRM + Engage', ARRAY['crm', 'engage'], ARRAY['whatsapp', 'calls'], now() + interval '2 seconds');
