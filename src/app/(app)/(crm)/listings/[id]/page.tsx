import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, gte, ilike, isNull, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { leadScope } from "@/server/leads/access";
import { formatBudget, formatMoney, LISTING_STATUS_LABELS, LISTING_STATUS_STYLES, SOURCE_LABELS, timeAgo } from "@/lib/labels";
import { ScoreBadge, StatusBadge } from "@/components/ui";
import { Icon } from "@/components/icons";
import { MarketCheckCard } from "@/components/market-check";
import { checkPrice } from "@/lib/market";
import { getMarket } from "@/server/market";
import { setListingStatusAction } from "@/app/(app)/inventory-actions";

export const metadata: Metadata = { title: "Listing" };

export default async function ListingPage({ params }: PageProps<"/listings/[id]">) {
  const session = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [row] = await db
    .select({ listing: schema.listings, agent: schema.users, project: schema.projects })
    .from(schema.listings)
    .leftJoin(schema.users, eq(schema.users.id, schema.listings.agentId))
    .leftJoin(schema.projects, eq(schema.projects.id, schema.listings.projectId))
    .where(and(eq(schema.listings.id, id), eq(schema.listings.orgId, session.org.id)))
    .limit(1);
  if (!row) notFound();
  const { listing: l, agent, project } = row;
  const canEdit = canManage(session.user.role) || l.agentId === session.user.id;

  // Matching: open leads who want this kind of property, in this area, with enough budget.
  const L = schema.leads;
  const wants = l.purpose === "sale" ? (["buy"] as const) : (["rent"] as const);
  const matchQuery = db
    .select()
    .from(L)
    .where(
      and(
        leadScope(session),
        notInArray(L.status, ["won", "lost"]),
        eq(L.purpose, wants[0]),
        l.area ? or(ilike(L.area, `%${l.area}%`), isNull(L.area)) : undefined,
        l.bedrooms != null ? or(eq(L.bedrooms, l.bedrooms), isNull(L.bedrooms)) : undefined,
        l.price ? or(gte(L.budgetMax, Math.round(l.price * 0.9)), isNull(L.budgetMax)) : undefined,
        l.price ? or(sql`${L.budgetMin} <= ${Math.round(l.price * 1.1)}`, isNull(L.budgetMin)) : undefined,
      ),
    )
    .orderBy(desc(L.score))
    .limit(10);
  const [matches, market] = await Promise.all([matchQuery, getMarket()]);

  const share = [
    `*${l.title}*`,
    [l.building, l.area].filter(Boolean).join(", "),
    [l.bedrooms != null ? (l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bed`) : null, l.bathrooms ? `${l.bathrooms} bath` : null, l.sizeSqft ? `${l.sizeSqft.toLocaleString()} sq ft` : null].filter(Boolean).join(" · "),
    l.price ? `${formatMoney(l.price)}${l.purpose === "rent" ? " / year" : ""}` : null,
    l.permitNumber ? `Permit: ${l.permitNumber}` : null,
    `Ref ${l.ref}`,
    agent ? `${agent.name}${agent.phone ? ` · ${agent.phone}` : ""}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <>
      <Link href="/listings" className="text-sm text-slate-500 hover:text-ink">← All listings</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-400">{l.ref} · For {l.purpose}{project ? ` · ${project.name}` : ""}</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{l.title}</h1>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${LISTING_STATUS_STYLES[l.status]}`}>{LISTING_STATUS_LABELS[l.status]}</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{[l.building, l.area].filter(Boolean).join(", ") || "No location"} · updated {timeAgo(l.updatedAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="btn-primary">
            <Icon name="chat" /> Share on WhatsApp
          </a>
          {canEdit && <Link href={`/listings/${l.id}/edit`} className="btn-secondary">Edit</Link>}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="card p-5">
            <p className="font-display text-3xl font-bold">
              {l.price ? formatMoney(l.price) : "Price on request"}
              {l.purpose === "rent" && l.price ? <span className="text-base font-normal text-slate-500"> / year</span> : null}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              {[
                ["Type", l.propertyType ?? "—"],
                ["Bedrooms", l.bedrooms == null ? "—" : l.bedrooms === 0 ? "Studio" : String(l.bedrooms)],
                ["Bathrooms", l.bathrooms != null ? String(l.bathrooms) : "—"],
                ["Size", l.sizeSqft ? `${l.sizeSqft.toLocaleString()} sq ft` : "—"],
                ["Price / sq ft", l.price && l.sizeSqft ? formatMoney(Math.round(l.price / l.sizeSqft)) : "—"],
                ["Trakheesi permit", l.permitNumber ?? "Missing"],
                ["Agent", agent?.name ?? "No agent"],
                ["Project", project?.name ?? "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-slate-500">{k}</dt>
                  <dd className={`font-medium ${v === "Missing" ? "text-coral-dark" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>
            {l.description && <p className="mt-5 whitespace-pre-wrap border-t border-line pt-4 text-sm text-slate-700">{l.description}</p>}
          </section>

          <MarketCheckCard check={checkPrice(market, l)} through={market.through} size={l.sizeSqft} />

          <section className="card p-5">
            <h2 className="font-bold">Leads that match</h2>
            <p className="mb-4 text-xs text-slate-500">Open leads looking to {wants[0]} in this area, with a fitting budget and bedrooms. Call them first.</p>
            <ul className="divide-y divide-line">
              {matches.map((m) => (
                <li key={m.id}>
                  <Link href={`/leads/${m.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:opacity-80">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{m.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {SOURCE_LABELS[m.source]} · {m.area ?? "Any area"} · {formatBudget(m.budgetMin, m.budgetMax)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={m.status} />
                      <ScoreBadge score={m.score} />
                    </div>
                  </Link>
                </li>
              ))}
              {matches.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No open leads match yet. New matching leads will appear here.</li>}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          {canEdit && (
            <section className="card p-5">
              <h2 className="mb-3 font-bold">Status</h2>
              <form action={setListingStatusAction.bind(null, l.id)} className="flex gap-2">
                <select name="status" defaultValue={l.status} key={l.status} className="input">
                  {Object.entries(LISTING_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button className="btn-secondary">Update</button>
              </form>
            </section>
          )}
          <section className="card p-5">
            <h2 className="mb-2 font-bold">WhatsApp message</h2>
            <p className="mb-3 text-xs text-slate-500">This is what the share button sends.</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-canvas p-3 font-sans text-xs text-slate-700">{share}</pre>
          </section>
        </div>
      </div>
    </>
  );
}
