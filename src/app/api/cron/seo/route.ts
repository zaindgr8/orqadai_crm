import { timingSafeEqual } from "node:crypto";
import { runRankChecksForAll } from "@/server/seo/rank";

export const dynamic = "force-dynamic";

/**
 * Orqad AI SEO's weekly rank checks for every company, for an outside scheduler (cron-job.org, GitHub
 * Actions…) to call every hour or so: `Authorization: Bearer $CRON_SECRET`. Checks also
 * run while people use SEO, so this only matters for quiet hours.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const results = await runRankChecksForAll();
  return Response.json({ ok: true, companies: Object.keys(results).length, results });
}

export const GET = handle;
export const POST = handle;
export const maxDuration = 60;
