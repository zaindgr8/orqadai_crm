"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCompetitorAction } from "../../actions";

export function AddCompetitor({ project, domain, added }: { project: string; domain: string; added: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState(added);
  const [busy, start] = useTransition();
  if (done) return <span className="text-xs text-emerald-600">Competitor ✓</span>;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() =>
        start(async () => {
          const r = await addCompetitorAction(project, domain);
          if (!r?.error) {
            setDone(true);
            router.refresh();
          }
        })
      }
      className="text-xs font-semibold text-brand hover:underline"
    >
      {busy ? "Adding…" : "Add"}
    </button>
  );
}
