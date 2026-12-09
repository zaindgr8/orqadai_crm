"use client";

import { useEffect } from "react";

/** Wait for every photo, so the PDF has no blanks (but not forever on a slow connection). */
async function printWhenReady() {
  const pictures = [...document.images].map((i) => i.decode().catch(() => {}));
  await Promise.race([Promise.all([...pictures, document.fonts.ready]), new Promise((r) => setTimeout(r, 15_000))]);
  window.print();
}

/** "Save as PDF" uses the browser's print dialog; ?print=1 opens it straight away. */
export function PrintButton({ auto }: { auto: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(printWhenReady, 300);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <button type="button" onClick={printWhenReady} className="btn-primary h-9 shadow-lg">
      Save as PDF
    </button>
  );
}
