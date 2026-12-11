"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A thin bar at the top from the moment a link is clicked until its page is showing. Switching tabs or
 * filters on the same page has no loading screen, so without this it looks like nothing happened.
 */
export function NavProgress() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const begin = () => {
      setFrom(here);
      clearTimeout(timeout);
      timeout = setTimeout(() => setFrom(null), 15_000);
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      begin();
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (!form.hasAttribute("data-nav")) return;
      const next = new URLSearchParams(new FormData(form) as unknown as Record<string, string>).toString();
      if (next !== window.location.search.slice(1)) begin();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [here]);

  if (from !== here) return null;
  return <div role="progressbar" aria-label="Loading page" className="nav-progress" />;
}
