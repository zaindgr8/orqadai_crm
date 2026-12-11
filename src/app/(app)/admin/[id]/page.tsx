import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requirePlatformAdmin } from "@/server/auth";
import { formatMoney, formatPhone, nowMs, timeAgo } from "@/lib/labels";
import { Initials } from "@/components/ui";
import { approveOrgAction, openEngageAction, suspendOrgAction, toggleUserActiveAction } from "../actions";
import { orgHasProduct } from "@/server/products";
import { AddUserForm, ResetPasswordForm, SeoLimitForm } from "../forms";
import { AccessForm, RejectForm } from "../access-form";
import { packageOption } from "../package-option";
import { companyPlan, listPackages } from "@/server/packages";
import { engageByCompany } from "@/engage/lib/tenant/companies";
import { addMonths, dubaiDay } from "@/lib/plan-dates";
import { AiKeyForm } from "../../settings/ai-key-form";
import { companyAi } from "@/server/ai/agent";
import { spentThisMonth } from "@/server/seo/dataforseo";
import { fmtDate, StatusPill } from "../ui";

export const metadata: Metadata = { title: "Admin · Company" };

export default async function AdminCompanyPage({ params, searchParams }: PageProps<"/admin/[id]">) {
  const session = await requirePlatformAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.id, id)).limit(1);
  if (!org) notFound();

  const [members, [usage], seoSpent, ai, engage, packages, plan] = await Promise.all([
    db.select().from(schema.users).where(eq(schema.users.orgId, id)).orderBy(asc(schema.users.createdAt)),
    db
      .select({
        leads: sql<number>`(select count(*) from ${schema.leads} where org_id = ${id})`.mapWith(Number),
        leads30: sql<number>`(select count(*) from ${schema.leads} where org_id = ${id} and created_at > now() - interval '30 days')`.mapWith(Number),
        listings: sql<number>`(select count(*) from ${schema.listings} where org_id = ${id})`.mapWith(Number),
        lastActivity: sql<Date | null>`(select max(created_at) from ${schema.activities} where org_id = ${id})`.mapWith((v) => (v ? new Date(v) : null)),
      })
      .from(sql`(select 1) as one`),
    spentThisMonth(id),
    companyAi(id),
    engageByCompany(),
    listPackages(),
    companyPlan(id),
  ]);

  const activeUsers = members.filter((m) => m.isActive).length;
  const today = dubaiDay(nowMs());
  const approving = org.status === "pending" || org.status === "rejected";
  const until = org.accessUntil ? dubaiDay(org.accessUntil.getTime()) : approving ? addMonths(today, 12) : "";
  const ws = engage?.byOrg.get(id);
  const owner = members.find((m) => m.role === "owner" && m.isActive);

  return (
    <>
      <Link href="/admin" className="text-sm text-slate-500 hover:text-ink">← Companies</Link>
      {sp.created && (
        <p className="mt-4 rounded-lg border border-mint bg-mint-soft px-4 py-3 text-sm text-brand-dark">
          Company created and switched on. Send the owner their email and temporary password. They sign in at <b>/login</b>.
          {sp.created === "engage" && " Engage isn't set up yet: press Save below to try again."}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold">{org.name}</h1>
            <StatusPill status={org.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Joined {fmtDate(org.createdAt)}
            {org.approvedAt ? ` · approved ${fmtDate(org.approvedAt)}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {org.status === "suspended" && (
            <form action={approveOrgAction.bind(null, org.id)}>
              <button className="btn-primary h-10">Switch back on</button>
            </form>
          )}
          {org.status === "active" && org.id !== session.org.id && (
            <form action={suspendOrgAction.bind(null, org.id)}>
              <button className="btn-secondary h-10">Suspend</button>
            </form>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Seats used", `${activeUsers} / ${org.seats}`],
          ["Price / year", org.annualPrice ? formatMoney(org.annualPrice) : "—"],
          ["Leads (30 days)", String(usage.leads30)],
          ["Listings", String(usage.listings)],
          ["Last activity", usage.lastActivity ? timeAgo(usage.lastActivity) : "None yet"],
        ].map(([l, v]) => (
          <div key={l} className="card p-4">
            <p className="text-xs text-slate-500">{l}</p>
            <p className="mt-1 font-display text-xl font-bold">{v}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="card p-6 lg:col-span-5">
          <h2 className="mb-4 text-lg font-bold">Package and access</h2>
          {plan?.rejectReason && org.status === "rejected" && <p className="mb-4 text-sm text-coral-dark">Rejected: {plan.rejectReason}</p>}
          <AccessForm
            orgId={org.id}
            approving={approving}
            today={today}
            locked={!engage}
            packages={(packages ?? []).map(packageOption)}
            start={{
              name: org.name,
              packageId: plan?.packageId ?? "",
              products: org.products.filter((k) => k === "crm" || k === "engage"),
              modules: ws?.modules ?? ["whatsapp", "calls"],
              autoListing: ws?.features.includes("proptech_auto_listing") ?? false,
              seats: org.seats,
              until,
              price: org.annualPrice,
              note: org.adminNote ?? "",
            }}
          />
          {orgHasProduct(org, "seo") && (
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
              <div>
                <p className="font-semibold">SEO data allowance</p>
                <p className="text-sm text-slate">Used US${seoSpent.toFixed(2)} of US${org.seoMonthlyLimitUsd} this month. Searches stop at the limit; it resets on the 1st.</p>
              </div>
              <SeoLimitForm orgId={org.id} limit={org.seoMonthlyLimitUsd} />
            </div>
          )}
        </section>

        <section className="card p-6 lg:col-span-5">
          <h2 className="text-lg font-bold">AI key</h2>
          <p className="mb-4 mt-1 text-sm text-slate">
            Assign the AI that everyone in this company uses for Nova. If you leave it empty, the company or each person can add their own key in Settings.
          </p>
          <AiKeyForm scope={`org:${org.id}`} current={ai && { provider: ai.provider, providerName: ai.providerName, baseUrl: ai.baseUrl, model: ai.model, keyLast4: ai.keyLast4, autoAct: ai.autoAct }} />
        </section>

        {org.status === "pending" && org.id !== session.org.id && (
          <section id="reject" className="card scroll-mt-6 p-6 lg:col-span-5">
            <h2 className="mb-3 text-lg font-bold">Reject this company</h2>
            <p className="mb-4 text-sm text-slate-600">They won&apos;t be able to use Orqad AI. Nothing is deleted, and you can approve them later.</p>
            <RejectForm orgId={org.id} company={org.name} ownerEmail={owner?.email ?? null} />
          </section>
        )}

        {(orgHasProduct(org, "engage") || ws) && (
          <section className="card p-6 lg:col-span-2">
            <h2 className="text-lg font-bold">Engage</h2>
            {!engage ? <p className="mt-2 text-sm text-slate-500">Engage can&apos;t be reached right now.</p>
              : !ws ? <p className="mt-2 text-sm text-slate-500">Not set up yet. Press Save under Package and access to set it up.</p>
              : (
                <>
                  <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 text-sm">
                    <dt className="text-slate-500">Status</dt><dd>{ws.status === "active" ? "On" : "Paused"}</dd>
                    <dt className="text-slate-500">WhatsApp</dt><dd>{ws.connected.whatsapp ? "Connected" : "Not connected"}</dd>
                    <dt className="text-slate-500">AI voice calls</dt><dd>{ws.connected.calls ? "Connected" : "Not connected"}</dd>
                    <dt className="text-slate-500">Chats</dt><dd className="tabular-nums">{ws.conversations}</dd>
                    <dt className="text-slate-500">People who use it</dt><dd className="tabular-nums">{ws.users}</dd>
                    <dt className="text-slate-500">Setup steps done</dt><dd className="tabular-nums">{ws.setup.filter((x) => x.done).length} of {ws.setup.length}</dd>
                  </dl>
                  <form action={openEngageAction.bind(null, ws.id)} className="mt-4"><button className="btn-secondary">Open their Engage</button></form>
                </>
              )}
          </section>
        )}

        <section className={`card p-6 ${orgHasProduct(org, "engage") || ws ? "lg:col-span-3" : "lg:col-span-5"}`}>
          <h2 className="text-lg font-bold">Who has access</h2>
          <p className="text-xs text-slate-500">
            {activeUsers} active of {org.seats} seats. The company&apos;s owner can add agents up to the seat limit; you can add anyone here.
          </p>
          <ul className="mt-4 divide-y divide-line">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-start gap-3 py-3">
                <Initials name={m.name} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${m.isActive ? "" : "text-slate-400 line-through"}`}>
                    {m.name} <span className="text-xs font-normal capitalize text-slate-500">· {m.role}</span>
                    {m.isPlatformAdmin && <span className="ml-1 rounded bg-coral-soft px-1 text-[10px] text-coral-dark">Devmate admin</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {m.email}
                    {m.phone && (
                      <>
                        {" · "}
                        <a href={`tel:+${m.phone}`} className="text-brand hover:underline">{formatPhone(m.phone)}</a>
                        {" · "}
                        <a href={`https://wa.me/${m.phone}`} target="_blank" rel="noreferrer" className="text-brand hover:underline">WhatsApp</a>
                      </>
                    )}
                  </p>
                  <details className="text-xs">
                    <summary className="cursor-pointer text-brand hover:underline">Change password</summary>
                    <ResetPasswordForm orgId={org.id} userId={m.id} />
                  </details>
                </div>
                {m.id !== session.user.id && (
                  <form action={toggleUserActiveAction.bind(null, org.id, m.id)}>
                    <button className="btn-secondary h-8 px-3 text-xs">{m.isActive ? "Turn off" : "Turn on"}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <AddUserForm orgId={org.id} />
        </section>
      </div>
    </>
  );
}
