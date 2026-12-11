import { NextResponse, type NextRequest } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, getCurrentUser, orgHasAccess } from "@/server/auth";
import { orgHasProduct } from "@/server/products";
import { leadScope } from "@/server/leads/access";
import { leadMatches, like } from "@/server/leads/list";
import { dealScope } from "@/server/deals";
import { inTeam } from "@/server/team";
import { formatPhone, formatMoney, STATUS_LABELS, LISTING_STATUS_LABELS, DEAL_STAGE_LABELS } from "@/lib/labels";

/** Cmd+K: everything in the CRM this person may see that matches. */
export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session || (!orgHasAccess(session.org) && !session.user.isPlatformAdmin)) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!orgHasProduct(session.org, "crm") && !session.user.isPlatformAdmin) return NextResponse.json({ hits: [] });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ hits: [] });

  const { leads: L, listings: Li, deals: D, projects: P, users: U } = schema;
  const org = session.org.id;
  const m = like(q);
  const [leads, listings, deals, projects, people] = await Promise.all([
    db.select().from(L).where(and(leadScope(session), leadMatches(q))).orderBy(desc(L.lastActivityAt)).limit(6),
    db.select().from(Li).where(and(eq(Li.orgId, org), or(ilike(Li.title, m), ilike(Li.ref, m), ilike(Li.area, m), ilike(Li.building, m)))).orderBy(desc(Li.updatedAt)).limit(4),
    db.select().from(D).where(and(dealScope(session), or(ilike(D.title, m), ilike(D.invoiceNo, m)))).orderBy(desc(D.bookedAt)).limit(4),
    db.select().from(P).where(and(eq(P.orgId, org), or(ilike(P.name, m), ilike(P.developer, m)))).limit(4),
    canManage(session.user.role) ? db.select({ id: U.id, name: U.name }).from(U).where(and(eq(U.orgId, org), eq(U.isActive, true), inTeam(session, U.id), ilike(U.name, m))).limit(4) : [],
  ]);
  const hits = [
    ...leads.map((l) => ({ group: "Leads", icon: "leads", title: l.name, sub: [l.phone && formatPhone(l.phone), STATUS_LABELS[l.status], l.area].filter(Boolean).join(" · "), href: `/leads/${l.id}` })),
    ...listings.map((l) => ({ group: "Listings", icon: "building", title: l.title, sub: [l.ref, l.price && formatMoney(l.price, session.org.currency), LISTING_STATUS_LABELS[l.status]].filter(Boolean).join(" · "), href: `/listings/${l.id}` })),
    ...deals.map((d) => ({ group: "Deals", icon: "wallet", title: d.title, sub: [formatMoney(d.dealValue, session.org.currency), DEAL_STAGE_LABELS[d.stage]].join(" · "), href: d.leadId ? `/leads/${d.leadId}` : `/deals${d.stage === "cancelled" ? "?stage=cancelled" : ""}` })),
    ...projects.map((p) => ({ group: "Projects", icon: "layers", title: p.name, sub: [p.developer, p.area].filter(Boolean).join(" · "), href: `/projects/${p.id}` })),
    ...people.map((p) => ({ group: "Team", icon: "target", title: p.name, sub: "Team member", href: `/team/${p.id}` })),
  ];
  return NextResponse.json({ hits }, { headers: { "cache-control": "no-store" } });
}
