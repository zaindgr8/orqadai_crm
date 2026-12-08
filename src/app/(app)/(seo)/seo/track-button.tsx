"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { trackKeywordsAction } from "./actions";

/** Track one keyword (or several, chosen in a table) in a project's rankings. */
export function TrackButton({ project, keywords, volumes, tracked = false, label }: {
  project: string;
  keywords: string[];
  volumes?: Record<string, number | null>;
  tracked?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [done, setDone] = useState(tracked);
  const [err, setErr] = useState<string>();
  const [busy, start] = useTransition();
  if (done && !label) return <span className="text-xs text-emerald-600">Tracking ✓</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={busy || !keywords.length}
        onClick={() =>
          start(async () => {
            const r = await trackKeywordsAction(project, keywords, volumes);
            if (r?.error) setErr(r.error);
            else {
              setDone(true);
              router.refresh();
            }
          })
        }
        className={label ? "btn-secondary h-8 px-3 text-xs" : "text-xs font-semibold text-brand hover:underline"}
      >
        {busy ? "Adding…" : (label ?? "Track")}
      </button>
      {err && <span className="text-xs text-coral-dark">{err}</span>}
    </span>
  );
}
