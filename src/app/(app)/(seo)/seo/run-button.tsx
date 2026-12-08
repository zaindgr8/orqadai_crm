"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { runToolAction, type SeoState, type Tool } from "./actions";

/** Runs one SEO tool and shows the saved result. Says up front what it costs. */
export function RunButton({ project, tool, arg, label, cost, busyLabel = "Working… this can take up to a minute", primary = true }: {
  project: string; tool: Tool; arg?: string; label: string; cost?: string; busyLabel?: string; primary?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<SeoState>();
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            setMsg(undefined);
            const r = await runToolAction(project, tool, arg);
            setMsg(r);
            if (!r?.error) router.refresh();
          })
        }
        className={primary ? "btn-primary" : "btn-secondary"}
      >
        {busy ? busyLabel : label}
      </button>
      {cost && !busy && <span className="text-xs text-slate-500">{cost}</span>}
      {msg?.error && <p className="w-full text-sm text-coral-dark">{msg.error}</p>}
    </div>
  );
}
