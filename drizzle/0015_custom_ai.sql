ALTER TYPE "public"."ai_provider" ADD VALUE 'custom';--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "provider_name" text;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "base_url" text;