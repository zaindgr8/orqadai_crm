"use client";

import { useState } from "react";

/** A value with a Copy button (addresses, URLs, keys). */
export function CopyField({ value, label, mono = true }: { value: string; label?: string; mono?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div className="min-w-0">
      {label && <p className="label">{label}</p>}
      <div className="flex gap-2">
        <code className={`block min-w-0 flex-1 break-all rounded-lg bg-canvas px-3 py-2 text-xs ${mono ? "font-mono" : ""}`}>{value}</code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setDone(true);
              setTimeout(() => setDone(false), 1500);
            } catch {
              /* clipboard blocked; the value can still be selected */
            }
          }}
          className="btn-secondary h-9 shrink-0 px-3 text-xs"
        >
          {done ? "Copied ✓" : "Copy"}
        </button>
      </div>
    </div>
  );
}
