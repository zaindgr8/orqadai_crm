import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, getCurrentUser, orgHasAccess } from "@/server/auth";
import { leadOrder, leadWhere } from "@/server/leads/list";
import { parseLeadQuery } from "@/lib/lead-view";
import { csvCell } from "@/lib/csv";
import { PURPOSE_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/labels";

/** The leads on screen as a spreadsheet. Managers only: agents shouldn't walk away with the client list. */
export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!canManage(session.user.role)) return NextResponse.json({ error: "Only owners and managers can export leads." }, { status: 403 });
  const query = parseLeadQuery(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await db
    .select({ l: schema.leads, agent: schema.users.name })
    .from(schema.leads)
    .leftJoin(schema.users, eq(schema.users.id, schema.leads.assignedToId))
    .where(leadWhere(session, query))
    .orderBy(...leadOrder(query))
    .limit(20_000);
  const day = (d: Date | null) => (d ? new Date(d.getTime() + 4 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "");
  const head = ["Name", "Phone", "Email", "Status", "Source", "Purpose", "Property type", "Area", "Bedrooms", "Budget from", "Budget to", "Score", "Agent", "Message", "Added (Dubai time)", "Last activity (Dubai time)"];
  const lines = rows.map(({ l, agent }) => [l.name, l.phone, l.email, STATUS_LABELS[l.status], SOURCE_LABELS[l.source], PURPOSE_LABELS[l.purpose], l.propertyType, l.area, l.bedrooms, l.budgetMin, l.budgetMax, l.score, agent, l.message, day(l.createdAt), day(l.lastActivityAt)]);
  // The mark at the start tells Excel it's UTF-8, so Arabic names survive.
  return new NextResponse("﻿" + [head, ...lines].map((r) => r.map(csvCell).join(",")).join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="leads-${day(new Date()).slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
