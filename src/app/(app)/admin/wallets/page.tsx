import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/server/auth";
import { supabaseConfigured } from "@/engage/lib/supabase";
import { walletOverview } from "@/engage/lib/billing/overview";
import { timeAgo } from "@/lib/labels";

export const metadata: Metadata = { title: "Admin · Engage wallets" };

const usd = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;

export default async function WalletsPage() {
  await requirePlatformAdmin();
  const rows = supabaseConfigured ? await walletOverview().catch((e) => (console.error("[admin] wallets", e), null)) : null;
  return (
    <>
      <h1 className="text-3xl font-bold">Engage wallets</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">Call credit, and what each company&apos;s AI calls cost over the last 30 days. In US dollars.</p>
      {!rows ? <p className="card p-10 text-center text-sm text-slate-500">Engage can&apos;t be reached right now.</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>{["Company", "Wallet", "AI calls (30 days)", "Twilio balance", "Last top-up", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-3 font-medium">{w.name}</td>
                  <td className={`px-4 py-3 tabular-nums ${w.balanceCents < 0 ? "font-semibold text-coral-dark" : ""}`}>{usd(w.balanceCents)}</td>
                  <td className="px-4 py-3 tabular-nums">{!w.retellConnected ? <span className="text-slate-400">Not connected</span> : w.retellError ? <span className="text-coral-dark">{w.retellError}</span> : `${usd(w.retellSpend30dCents)} · ${w.retellCalls30d} calls`}</td>
                  <td className="px-4 py-3 tabular-nums">{!w.twilioConnected ? <span className="text-slate-400">Not connected</span> : w.twilioError ? <span className="text-coral-dark">{w.twilioError}</span> : w.twilioBalanceMinor === null ? "—" : w.twilioCurrency === "USD" ? usd(w.twilioBalanceMinor) : `${(w.twilioBalanceMinor / 100).toFixed(2)} ${w.twilioCurrency}`}</td>
                  <td className="px-4 py-3 text-slate-500">{w.lastTopupAt ? timeAgo(new Date(w.lastTopupAt)) : "—"}</td>
                  <td className="px-4 py-3">{w.needsAttention && <span className="rounded-full bg-coral-soft px-2 py-0.5 text-xs font-medium text-coral-dark">Needs attention</span>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No Engage accounts yet.</td></tr>}
            </tbody>
          </table>
          <p className="border-t border-line px-4 py-3 text-xs text-slate-500">Retell doesn&apos;t share its own credit balance. If a wallet has money but calls stop, check Auto Recharge in Retell. A Twilio balance under $5 is flagged; at $0 Twilio stops the account.</p>
        </div>
      )}
    </>
  );
}
