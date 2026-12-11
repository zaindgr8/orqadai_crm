import "server-only";
import { q, sb } from "../supabase";
import { listWorkspaces, retellCreds, twilioCreds } from "../tenant/workspaces";
import { getWalletBalance, lowBalance, retellSpend30d } from "./wallet";
import { twilioBilling } from "./twilio";

/**
 * Every workspace's wallet, Retell spend and Twilio balance, flagged where attention is needed:
 * a negative or nearly-empty wallet, or a Twilio balance under $5. Retell's own credit can't be read.
 */
export async function walletOverview() {
  const rows = (await listWorkspaces()).map(async (ws) => {
    const [balanceCents, retell, twilio, lastTopup] = await Promise.all([
      getWalletBalance(ws.id),
      retellSpend30d(ws),
      twilioBilling(ws),
      sb<{ created_at: string }[]>(
        `wallet_transactions?workspace_id=eq.${q(ws.id)}&kind=eq.topup&status=eq.completed&select=created_at&order=created_at.desc&limit=1`,
      ),
    ]);
    const twilioLow = Boolean(twilio && !twilio.error && twilio.balanceMinor < 500);
    return {
      id: ws.id,
      name: ws.name,
      status: ws.status,
      plan: ws.plan,
      balanceCents,
      retellSpend30dCents: retell.costCents,
      retellCalls30d: retell.calls,
      retellConnected: Boolean(retellCreds(ws)),
      retellError: retell.error ?? null,
      twilioConnected: Boolean(twilioCreds(ws)),
      twilioBalanceMinor: twilio && !twilio.error ? twilio.balanceMinor : null,
      twilioCurrency: twilio?.currency ?? null,
      twilioError: twilio?.error ?? null,
      lastTopupAt: lastTopup[0]?.created_at ?? null,
      needsAttention: lowBalance(balanceCents, retell.costCents) || twilioLow,
    };
  });
  return Promise.all(rows);
}
