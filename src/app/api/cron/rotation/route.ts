import { timingSafeEqual } from "node:crypto";
import { db } from "@/server/db";
import { runRotationForAll } from "@/server/leads/rotation";

export const dynamic = "force-dynamic";

/**
 * Lead rotation for every company, for an outside scheduler (Vercel Cron, cron-job.org,
 * GitHub Actions…) to call every minute or few: `Authorization: Bearer $CRON_SECRET`.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const results = await runRotationForAll(db);
  return Response.json({ ok: true, companies: Object.keys(results).length, results });
}

export const GET = handle;
export const POST = handle;
