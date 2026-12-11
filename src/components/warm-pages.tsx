"use client";

import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

// Next's default only fetches the loading screen of a page; "full" fetches the page itself.
const FULL = { kind: "full" as PrefetchKind };

type Connection = { saveData?: boolean; effectiveType?: string };

/** The in-app page a link leads to, or null for anything that shouldn't be fetched ahead. */
function target(e: Event): string | null {
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  // /api answers data, and opening /b (a client's brochure) counts as a view.
  if (url.origin !== window.location.origin || /^\/(api|b)(\/|$)/.test(url.pathname)) return null;
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return url.pathname + url.search;
}

/**
 * Makes pages open quickly by fetching them before they're clicked: any link someone points at,
 * and, one at a time once the current page has settled, the pages people go to most.
 */
export function WarmPages({ pages }: { pages: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const list = pages.join(" ");

  useEffect(() => {
    const c = (navigator as Navigator & { connection?: Connection }).connection;
    if (c?.saveData || /2g/.test(c?.effectiveType ?? "")) return;

    const timers = list.split(" ").filter((p) => p && p !== path).map((p, i) =>
      setTimeout(() => { if (document.visibilityState === "visible") router.prefetch(p, FULL); }, 1200 + i * 350),
    );

    // Resting on a link for a moment, not just passing over it.
    let hover: ReturnType<typeof setTimeout> | undefined;
    const onOver = (e: Event) => {
      clearTimeout(hover);
      const page = target(e);
      if (page) hover = setTimeout(() => router.prefetch(page, FULL), 60);
    };
    const onDown = (e: Event) => {
      const page = target(e);
      if (page) router.prefetch(page, FULL);
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", onDown);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(hover);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [router, path, list]);

  return null;
}
