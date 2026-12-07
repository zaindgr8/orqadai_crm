import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { dealScope, splitCommission } from "@/server/deals";
import { DEAL_STAGE_LABELS, DEAL_STAGE_STYLES, DEAL_TYPE_LABELS, formatMoney, nowMs } from "@/lib/labels";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import { setDealStageAction } from "./actions";

export const metadata: Metadata = { title: "Deals" };

const TABS: (schema.DealStage | "all")[] = ["all", "booked", "invoiced", "collected", "cancelled"];

export default async function DealsPage({ searchParams }: PageProps<"/deals">) {
  const session = await requireUser();
  const sp = await searchParams;
  const tab = (typeof sp.stage === "string" && TABS.includes(sp.stage as never) ? sp.stage : "all") as (typeof TABS)[number];
  const D = schema.deals;
  const currency = session.org.currency;
  const manager = canManage(session.user.role);
  const yearStart = new Date(`${new Date(nowMs() + 4 * 3_600_000).getUTCFullYear()}-01-01T00:00:00+04:00`);

  const [rows, [totals]] = await Promise.all([
    db
      .select({ deal: D, agent: schema.users.name, leadName: schema.leads.name, project: schema.projects.name })
      .from(D)
      .leftJoin(schema.users, eq(schema.users.id, D.agentId))
      .leftJoin(schema.leads, eq(schema.leads.id, D.leadId))
      .leftJoin(schema.projects, eq(schema.projects.id, D.projectId))
      .where(and(dealScope(session), tab === "all" ? sql`${D.stage} <> 'cancelled'` : eq(D.stage, tab)))
      .orderBy(desc(D.bookedAt))
      .limit(300),
    db
      .select({
        booked: sql<number>`count(*) filter (where ${D.stage} = 'booked')`.mapWith(Number),
        bookedComm: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'booked'), 0)`.mapWith(Number),
        invoiced: sql<number>`count(*) filter (where ${D.stage} = 'invoiced')`.mapWith(Number),
        invoicedComm: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'invoiced'), 0)`.mapWith(Number),
        collectedYtd: sql<number>`coalesce(sum(${D.commission}) filter (where ${D.stage} = 'collected' and ${D.collectedAt} >= ${yearStart.toISOString()}::timestamptz), 0)`.mapWith(Number),
        volumeYtd: sql<number>`coalesce(sum(${D.dealValue}) filter (where ${D.stage} <> 'cancelled' and ${D.bookedAt} >= ${yearStart.toISOString()}::timestamptz), 0)`.mapWith(Number),
        collected: sql<number>`count(*) filter (where ${D.stage} = 'collected')`.mapWith(Number),
        cancelled: sql<number>`count(*) filter (where ${D.stage} = 'cancelled')`.mapWith(Number),
      })
      .from(D)
      .where(dealScope(session)),
  ]);

  const count = (t: (typeof TABS)[number]) =>
    t === "all" ? totals.booked + totals.invoiced + totals.collected : t === "booked" ? totals.booked : t === "invoiced" ? totals.invoiced : t === "collected" ? totals.collected : totals.cancelled;

  const tiles = [
    { label: "Booked, not invoiced", value: formatMoney(totals.bookedComm, currency), sub: `${totals.booked} deals · send the invoice`, icon: "file" as const },
    { label: "Invoiced, awaiting payment", value: formatMoney(totals.invoicedComm, currency), sub: `${totals.invoiced} invoices out`, icon: "clock" as const },
    { label: "Commission collected this year", value: formatMoney(totals.collectedYtd, currency), sub: "Cash in the bank", icon: "wallet" as const },
    { label: "Sales volume this year", value: formatMoney(totals.volumeYtd, currency), sub: "Total value of deals booked", icon: "trophy" as const },
  ];

  return (
    <>
      <PageHeader
        title="Deals and commission"
        subtitle={manager ? "Every closed deal, from booking to commission in the bank. Agent and co-broker splits worked out for you." : "Your closed deals and the commission you have earned."}
        actions={<Link href="/deals/new" className="btn-primary"><Icon name="plus" /> Record a deal</Link>}
      />

      {typeof sp.added === "string" && (
        <p className="mb-4 rounded-lg border border-mint bg-mint-soft/60 px-4 py-3 text-sm text-brand-dark">Deal recorded. The lead is now marked as closed.</p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-sand text-ink"><Icon name={t.icon} /></span>
            <p className="mt-3 font-display text-xl font-bold tabular-nums">{t.value}</p>
            <p className="text-xs font-medium">{t.label}</p>
            <p className="text-xs text-slate-500">{t.sub}</p>
          </div>
        ))}
      </div>

      <nav className="mb-4 flex w-fit flex-wrap gap-1 rounded-lg border border-line bg-white p-1 text-sm">
        {TABS.map((t) => (
          <Link key={t} href={{ query: t === "all" ? {} : { stage: t } }} className={`rounded-md px-3 py-1 ${tab === t ? "bg-ink text-white" : "text-slate-600 hover:bg-canvas"}`}>
            {t === "all" ? "Active" : DEAL_STAGE_LABELS[t]} ({count(t)})
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-brand-dark"><Icon name="trophy" className="h-6 w-6" /></span>
          <p className="font-display text-lg font-bold">{tab === "all" ? "Record your first deal" : "Nothing here"}</p>
          <p className="max-w-sm text-sm text-slate-500">When a client books, record the deal here. Orqad AI CRM tracks the invoice, the payment and each person&apos;s share, and your dashboard shows real revenue.</p>
          <Link href="/deals/new" className="btn-primary">Record a deal</Link>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-line text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Deal</th>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 text-right font-medium">Value</th>
                <th className="px-4 py-3 text-right font-medium">Commission</th>
                <th className="px-4 py-3 font-medium">Split</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Next step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ deal: d, agent, leadName, project }) => {
                const split = splitCommission(d);
                return (
                  <tr key={d.id} className={sp.added === d.id ? "bg-mint-soft/40" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{d.title}</p>
                      <p className="text-xs text-slate-500">
                        {DEAL_TYPE_LABELS[d.type]}
                        {project ? ` · ${project}` : ""}
                        {d.leadId && leadName ? (
                          <> · <Link href={`/leads/${d.leadId}`} className="text-brand hover:underline">{leadName}</Link></>
                        ) : null}
                        {" · booked "}
                        {dubaiDay(d.bookedAt)}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{agent ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatMoney(d.dealValue, currency)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      <span className="font-semibold">{formatMoney(d.commission, currency)}</span>
                      <span className="block text-xs text-slate-500">{(d.commissionBps / 100).toFixed(2).replace(/\.?0+$/, "")}%</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="block">Agent {formatMoney(split.agent, currency)}</span>
                      <span className="block">Company {formatMoney(split.company, currency)}</span>
                      {d.coBroker && <span className="block">{d.coBroker} {formatMoney(split.coBroker, currency)}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${DEAL_STAGE_STYLES[d.stage]}`}>{DEAL_STAGE_LABELS[d.stage]}</span>
                      {d.invoiceNo && <span className="mt-1 block text-xs text-slate-500">Inv {d.invoiceNo}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <NextStep deal={d} />
                      {(d.stage === "booked" || d.stage === "invoiced") && (
                        <form action={setDealStageAction.bind(null, d.id)} className="mt-1">
                          <input type="hidden" name="stage" value="cancelled" />
                          <button className="text-[11px] text-slate-400 hover:text-coral-dark hover:underline">Cancel deal</button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function NextStep({ deal }: { deal: schema.Deal }) {
  const action = setDealStageAction.bind(null, deal.id);
  if (deal.stage === "booked")
    return (
      <form action={action} className="flex items-center gap-2">
        <input type="hidden" name="stage" value="invoiced" />
        <input name="invoiceNo" placeholder="Invoice no." className="input h-8 w-28 py-1 text-xs" />
        <button className="btn-secondary h-8 px-2 text-xs">Invoiced</button>
      </form>
    );
  if (deal.stage === "invoiced")
    return (
      <form action={action}>
        <input type="hidden" name="stage" value="collected" />
        <button className="btn-primary h-8 px-3 text-xs">Mark paid</button>
      </form>
    );
  if (deal.stage === "cancelled")
    return (
      <form action={action}>
        <input type="hidden" name="stage" value="booked" />
        <button className="text-xs text-slate-500 underline hover:text-ink">Restore</button>
      </form>
    );
  return <span className="text-xs text-slate-500">Paid {deal.collectedAt ? dubaiDay(deal.collectedAt) : ""}</span>;
}

function dubaiDay(d: Date) {
  return new Date(d.getTime() + 4 * 3_600_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
