import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { formatMoney, LISTING_STATUS_LABELS, LISTING_STATUS_STYLES } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import { CHECK_STYLE, checkLabel } from "@/components/market-check";
import { checkPrice } from "@/lib/market";
import { getMarket } from "@/server/market";

export const metadata: Metadata = { title: "Listings" };

const TABS: (schema.ListingStatus | "all")[] = ["all", "live", "draft", "reserved", "sold", "rented", "archived"];

export default async function ListingsPage({ searchParams }: PageProps<"/listings">) {
  const session = await requireUser();
  const sp = await searchParams;
  const tab = (typeof sp.status === "string" && TABS.includes(sp.status as never) ? sp.status : "all") as (typeof TABS)[number];
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const purpose = sp.purpose === "sale" || sp.purpose === "rent" ? sp.purpose : null;
  const Li = schema.listings;

  const [rows, counts, market] = await Promise.all([
    db
      .select({ listing: Li, agent: schema.users.name })
      .from(Li)
      .leftJoin(schema.users, eq(schema.users.id, Li.agentId))
      .where(
        and(
          eq(Li.orgId, session.org.id),
          tab === "all" ? sql`${Li.status} <> 'archived'` : eq(Li.status, tab),
          purpose ? eq(Li.purpose, purpose) : undefined,
          q ? or(ilike(Li.title, `%${q}%`), ilike(Li.area, `%${q}%`), ilike(Li.building, `%${q}%`), ilike(Li.ref, `%${q}%`)) : undefined,
        ),
      )
      .orderBy(desc(Li.updatedAt))
      .limit(200),
    db.select({ status: Li.status, n: sql<number>`count(*)`.mapWith(Number) }).from(Li).where(eq(Li.orgId, session.org.id)).groupBy(Li.status),
    getMarket(),
  ]);
  const n = (s: schema.ListingStatus) => counts.find((c) => c.status === s)?.n ?? 0;
  const total = counts.filter((c) => c.status !== "archived").reduce((a, c) => a + c.n, 0);

  return (
    <>
      <PageHeader title="Listings" subtitle={`${n("live")} live · ${n("draft")} drafts · ${n("sold") + n("rented")} closed`} actions={<Link href="/listings/new" className="btn-primary"><Icon name="plus" /> Add listing</Link>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap gap-1 rounded-lg border border-line bg-white p-1 text-sm">
          {TABS.map((t) => (
            <Link key={t} href={{ query: { ...(t === "all" ? {} : { status: t }), ...(q ? { q } : {}), ...(purpose ? { purpose } : {}) } }} className={`rounded-md px-3 py-1 ${tab === t ? "bg-ink text-white" : "text-slate-600 hover:bg-canvas"}`}>
              {t === "all" ? `All (${total})` : `${LISTING_STATUS_LABELS[t]} (${n(t)})`}
            </Link>
          ))}
        </nav>
        <Form action="/listings" data-nav scroll={false} className="ml-auto flex gap-2">
          {tab !== "all" && <input type="hidden" name="status" value={tab} />}
          <select name="purpose" defaultValue={purpose ?? ""} className="input h-9 w-auto py-1">
            <option value="">Sale and rent</option>
            <option value="sale">Sale</option>
            <option value="rent">Rent</option>
          </select>
          <input name="q" defaultValue={q} placeholder="Search area, building, ref…" className="input h-9 w-56 py-1" />
          <button className="btn-secondary h-9">Search</button>
        </Form>
      </div>

      {rows.length === 0 ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-brand-dark"><Icon name="building" className="h-6 w-6" /></span>
          <p className="font-display text-lg font-bold">{q || tab !== "all" ? "No listings match" : "Add your first listing"}</p>
          <p className="max-w-sm text-sm text-slate-500">Keep every property in one place. Orqad AI CRM shows which open leads match each listing, so agents know who to call.</p>
          <Link href="/listings/new" className="btn-primary">Add listing</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ listing: l, agent }) => {
            const check = l.status === "sold" || l.status === "rented" ? null : checkPrice(market, l);
            return (
            <Link key={l.id} href={`/listings/${l.id}`} className="card group flex flex-col p-5 transition hover:border-brand">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">{l.ref} · For {l.purpose}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${LISTING_STATUS_STYLES[l.status]}`}>{LISTING_STATUS_LABELS[l.status]}</span>
              </div>
              <h3 className="mt-2 line-clamp-2 font-bold group-hover:text-brand">{l.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{[l.building, l.area].filter(Boolean).join(", ") || "No location yet"}</p>
              <p className="mt-3 font-display text-xl font-bold">{l.price ? formatMoney(l.price) : "Price on request"}{l.purpose === "rent" && l.price ? <span className="text-sm font-normal text-slate-500"> / year</span> : null}</p>
              {check?.ok && <p className="mt-2"><span title={`Compared with registered ${check.basis === "rent" ? "rents" : "sales"} in ${check.community} (Dubai Land Department records, via Data Dubai)`} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CHECK_STYLE[check.verdict]}`}>{checkLabel(check)}</span></p>}
              <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-4 text-xs text-slate-500">
                {l.bedrooms != null && <span>{l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bed`}</span>}
                {l.sizeSqft && <span>{l.sizeSqft.toLocaleString()} sq ft</span>}
                {l.propertyType && <span>{l.propertyType}</span>}
                <span className="ml-auto">{agent ?? "No agent"}</span>
              </div>
              {l.status === "live" && !l.permitNumber && <p className="mt-2 rounded bg-coral-soft px-2 py-1 text-[11px] text-coral-dark">Live without a Trakheesi permit number</p>}
            </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
