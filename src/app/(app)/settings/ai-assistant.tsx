"use client";

import { useActionState, useState } from "react";
import { createTokenAction, revokeTokenAction } from "./token-actions";

type Token = { id: string; name: string; prefix: string; readOnly: boolean; lastUsedAt: string | null; createdAt: string };

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="btn-secondary h-8 shrink-0 px-3 text-xs"
    >
      {done ? "Copied ✓" : "Copy"}
    </button>
  );
}

export function AiAssistant({ endpoint, tokens }: { endpoint: string; tokens: Token[] }) {
  const [state, action, pending] = useActionState(createTokenAction, undefined);
  const [tab, setTab] = useState<"claude" | "code" | "cursor" | "muse">("claude");
  const token = state?.token ?? "pm_pat_YOUR_TOKEN";

  const snippets = {
    claude: JSON.stringify({ mcpServers: { "orqad-ai": { command: "npx", args: ["-y", "mcp-remote", endpoint, "--header", `Authorization: Bearer ${token}`] } } }, null, 2),
    code: `claude mcp add --transport http orqad-ai ${endpoint} --header "Authorization: Bearer ${token}"`,
    cursor: JSON.stringify({ mcpServers: { "orqad-ai": { url: endpoint, headers: { Authorization: `Bearer ${token}` } } } }, null, 2),
    muse: `Build a custom integration to Orqad AI CRM, my real estate CRM. Its MCP server is at ${endpoint} (Streamable HTTP). It needs my token as an "Authorization: Bearer" header. Ask me for the token in your secure credential prompt; I won't paste it in chat. I want you to be able to find my leads, check my tasks and reports, log calls, book site visits and update lead statuses in any future conversation. Connect to it, test the read-only tools first, show me the results, and save the integration as a reusable skill.`,
  };
  const where = {
    claude: "Claude Desktop → Settings → Developer → Edit Config, paste into claude_desktop_config.json, then restart Claude.",
    code: "Run this in your terminal.",
    cursor: "Cursor → Settings → MCP → Add new server (mcp.json).",
    muse: "Open Meta Muse, start a new chat and send this message. When Muse asks for the key, paste your token into its secure credential prompt, never into the chat. Then, in Muse settings, set the Orqad AI CRM connector to \"approval required\" so Muse asks before changing anything.",
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="label">Server address</p>
        <div className="flex gap-2">
          <code className="block flex-1 break-all rounded-lg bg-canvas px-3 py-2 font-mono text-xs">{endpoint}</code>
          <Copy text={endpoint} />
        </div>
      </div>

      <form action={action} className="space-y-2">
        <p className="label">Your tokens</p>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <input name="name" required maxLength={60} placeholder="Name, e.g. Claude on my laptop" className="input" />
          <select name="access" defaultValue="write" aria-label="Access" className="input w-auto shrink-0">
            <option value="write">Read and write</option>
            <option value="read">Read only</option>
          </select>
          <button disabled={pending} className="btn-primary shrink-0">{pending ? "Creating…" : "Create token"}</button>
        </div>
        {state?.error && <p className="text-sm text-coral-dark">{state.error}</p>}
        {state?.token && (
          <div className="rounded-lg border border-mint bg-mint-soft p-3">
            <p className="text-sm font-semibold text-brand-dark">Copy your token now. You won&apos;t see it again.</p>
            <div className="mt-2 flex gap-2">
              <code className="block flex-1 break-all rounded bg-white px-2 py-1.5 font-mono text-xs">{state.token}</code>
              <Copy text={state.token} />
            </div>
            <p className="mt-2 text-xs text-slate-600">Anyone with this token can see and change the leads you can. Keep it private.</p>
          </div>
        )}
      </form>

      <ul className="divide-y divide-line rounded-lg border border-line">
        {tokens.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{t.name}</p>
              <p className="text-xs text-slate-500">
                <span className="font-mono">{t.prefix}…</span> · {t.readOnly ? "read only" : "read and write"} · {t.lastUsedAt ? `last used ${new Date(t.lastUsedAt).toLocaleDateString("en-GB")}` : "never used"}
              </p>
            </div>
            <form action={revokeTokenAction.bind(null, t.id)}>
              <button className="text-xs text-coral-dark hover:underline">Turn off</button>
            </form>
          </li>
        ))}
        {tokens.length === 0 && <li className="px-3 py-4 text-center text-sm text-slate-500">No tokens yet.</li>}
      </ul>

      <div>
        <p className="label">Connect your AI assistant</p>
        <div className="mb-2 flex flex-wrap gap-1 text-xs">
          {(["claude", "code", "cursor", "muse"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 font-medium ${tab === k ? "bg-ink text-white" : "bg-canvas text-slate-600"}`}>
              {k === "claude" ? "Claude Desktop" : k === "code" ? "Claude Code" : k === "cursor" ? "Cursor" : "Meta Muse"}
            </button>
          ))}
        </div>
        <p className="mb-2 text-xs text-slate-500">{where[tab]}</p>
        {tab === "muse" && /\/\/(localhost|127\.0\.0\.1)/.test(endpoint) && (
          <p className="mb-2 rounded-lg bg-coral-soft px-3 py-2 text-xs text-coral-dark">
            Meta Muse runs in Meta&apos;s cloud and can&apos;t reach this computer. Use this tab on your live Orqad AI CRM site (orqadcrm.devmatesolutions.com) instead.
          </p>
        )}
        <div className="relative">
          <pre className={`overflow-x-auto rounded-lg bg-ink p-3 pr-16 font-mono text-xs text-white/90 ${tab === "muse" ? "whitespace-pre-wrap" : ""}`}>{snippets[tab]}</pre>
          <div className="absolute right-2 top-2">
            <Copy text={snippets[tab]} />
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Then ask things like “Which of my leads haven&apos;t been called back today?”, “Book a site visit with Ahmed tomorrow at 4 pm” or “How did each agent do this week?”
        </p>
      </div>
    </div>
  );
}
