import { engageAccess } from "@/engage/lib/auth/current";
import { EngageMemory } from "@/engage/lib/remember";
import { getWorkspace } from "@/engage/lib/tenant/workspaces";
import WorkspaceBlocked from "@/engage/components/shell/WorkspaceBlocked";

/** Engage pages (WhatsApp & Instagram inbox, AI agent, AI voice calls): for companies the admin has given Engage. */
export default async function EngageLayout({ children }: { children: React.ReactNode }) {
  const access = await engageAccess().catch((e) => ({ error: e instanceof Error && !/not configured/i.test(e.message) ? e.message : "Engage isn't connected on this server yet." }));
  if (!access || "error" in access) {
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <p className="eyebrow">Orqad AI Engage</p>
        <h1 className="mt-2 font-display text-2xl font-bold">WhatsApp, Instagram and AI voice calls</h1>
        <p className="mt-3 text-slate">{access?.error ?? "Please sign in again."}</p>
      </div>
    );
  }
  const ws = await getWorkspace(access.user.workspace).catch(() => null);
  if (!access.user.platformAdmin && (!ws || ws.status !== "active")) {
    return <WorkspaceBlocked name={ws?.name ?? access.user.workspaceName} status={ws?.status ?? "missing"} />;
  }
  return <div className="engage-app"><EngageMemory id={`${access.user.workspace}|${access.user.username}`}>{children}</EngageMemory></div>;
}
