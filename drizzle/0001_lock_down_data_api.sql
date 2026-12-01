-- PropMate talks to Postgres directly from the server. Supabase also exposes
-- the public schema through its Data API (publishable key), so turn on row
-- level security with no policies: nothing is readable through that API.
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "organizations", "users", "leads", "activities", "tasks" FROM anon, authenticated;
