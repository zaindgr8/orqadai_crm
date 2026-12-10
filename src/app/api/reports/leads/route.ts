import { NextResponse, type NextRequest } from "next/server";
import { canManage, getCurrentUser, orgHasAccess } from "@/server/auth";
import { exportLeads, parseReportFilters } from "@/server/reports";
import { formatPhone, LOST_REASON_LABELS, PURPOSE_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/labels";

function cell(v: unknown) {
  if (v == null) return "";
  let s = v instanceof Date ? v.toISOString().replace("T", " ").slice(0, 16) : String(v);
  // Stop spreadsheet formula injection.
  if (/^[=+\-@]/.test(s) && !/^\+[\d ]+$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV export of leads with the report's filters. Opens in Excel or Google Sheets. */
export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session || !orgHasAccess(session.org)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const f = parseReportFilters(sp, Date.now(), canManage(session.user.role));
  const rows = await exportLeads(session, f);

  const header = ["Created", "Name", "Phone", "Email", "Source", "Status", "Lost reason", "Looking to", "Type", "Area", "Bedrooms", "Budget min", "Budget max", "Score", "Agent", "First call"];
  const lines = [header.join(",")];
  for (const { lead: l, agent } of rows) {
    lines.push(
      [
        l.createdAt,
        l.name,
        l.phone ? formatPhone(l.phone) : "",
        l.email,
        SOURCE_LABELS[l.source],
        STATUS_LABELS[l.status],
        l.lostReason ? LOST_REASON_LABELS[l.lostReason] : "",
        PURPOSE_LABELS[l.purpose],
        l.propertyType,
        l.area,
        l.bedrooms,
        l.budgetMin,
        l.budgetMax,
        l.score,
        agent ?? "Unassigned",
        l.firstResponseAt,
      ]
        .map(cell)
        .join(","),
    );
  }
  return new NextResponse("﻿" + lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="orqad-ai-leads-${f.fromKey}-to-${f.toKey}.csv"`,
      "cache-control": "no-store",
    },
  });
}
