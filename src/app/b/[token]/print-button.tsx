"use client";

import { useEffect } from "react";

/** "Save as PDF" uses the browser's print dialog; ?print=1 opens it straight away. */
export function PrintButton({ auto }: { auto: boolean }) {
  useEffect(() => {
    if (!auto) return;
    // Give photos a moment to load before the dialog snapshots the page.
    const t = setTimeout(() => window.print(), 1200);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <button type="button" onClick={() => window.print()} className="btn-secondary h-8 px-3 text-xs print:hidden">
      Save as PDF
    </button>
  );
}
