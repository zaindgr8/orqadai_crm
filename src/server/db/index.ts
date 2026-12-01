import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

// Supabase's transaction pooler (port 6543) doesn't support prepared statements.
const client =
  globalForDb.pgClient ??
  postgres(url, { max: 10, prepare: false, ssl: isLocal ? false : "require" });

if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export { schema };
