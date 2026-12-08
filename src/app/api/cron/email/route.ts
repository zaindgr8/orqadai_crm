import { timingSafeEqual } from "node:crypto";
import { emailBaseUrl, runEmailForAll } from "@/server/email/outreach/engine";

export const dynamic = "force-dynamic";

/**
 * Orqad AI Email's queue for every company, for an outside scheduler (cron-job.org, GitHub
 * Actions…) to call every few minutes: `Authorization: Bearer $CRON_SECRET`. The queue also
 * runs while people use Email, so this only matters for quiet hours.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const results = await runEmailForAll(emailBaseUrl(new URL(req.url).origin));
  return Response.json({ ok: true, companies: Object.keys(results).length, results });
}

export const GET = handle;
export const POST = handle;
